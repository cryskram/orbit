import "@fontsource-variable/schibsted-grotesk";
import {
  MAX_UPLOAD_BYTES,
  fileUrl,
  isSessionExpired,
  list,
  makeFolder,
  remove,
  removeFolder,
  share,
  upload,
} from "./api";
import "./style.css";

type FileEntry = {
  key: string;
  size: number;
  uploaded: string;
  type: string;
};

type SortMode = "newest" | "name" | "size";

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);
const IMAGE_NAME = /\.(png|jpe?g|gif|webp|avif)$/i;
const PHOTO_TARGET = 220;
const PHOTO_GAP = 8;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className !== undefined) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function button(
  label: string,
  className: string,
  onClick: () => void,
): HTMLButtonElement {
  const node = el("button", className, label);
  node.type = "button";
  node.addEventListener("click", onClick);
  return node;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = units[0] as string;
  for (const next of units) {
    unit = next;
    if (value < 1024) {
      break;
    }
    value /= 1024;
  }
  return `${value.toFixed(1)} ${unit}`;
}

function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatDate(uploaded: string): string {
  const date = new Date(uploaded);
  if (Number.isNaN(date.getTime())) {
    return uploaded;
  }
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isImage(file: FileEntry): boolean {
  return IMAGE_TYPES.has(file.type) || IMAGE_NAME.test(file.key);
}

function focusable(container: HTMLElement): HTMLElement[] {
  const nodes = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])',
  );
  return Array.from(nodes).filter((node) => node.offsetParent !== null);
}

function trapTab(event: KeyboardEvent, container: HTMLElement): void {
  const nodes = focusable(container);
  if (nodes.length === 0) {
    return;
  }
  const first = nodes[0] as HTMLElement;
  const last = nodes[nodes.length - 1] as HTMLElement;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

const root = document.getElementById("app");
if (root === null) {
  throw new Error("Missing #app element");
}

function prefixFromUrl(): string {
  const value = new URLSearchParams(location.search).get("prefix") ?? "";
  return value === "" || value.endsWith("/") ? value : `${value}/`;
}

let prefix = prefixFromUrl();
let folders: string[] = [];
let files: FileEntry[] = [];
let cursor: string | undefined;
let loaded = false;
let filter = "";
let sortMode: SortMode = "newest";
let displayedImages: FileEntry[] = [];
const knownNames = new Set<string>();
const aspects = new Map<string, number>();

const topbar = el("header", "topbar");
const pathNav = el("nav", "path");
pathNav.setAttribute("aria-label", "Breadcrumb");
const topActions = el("div", "top-actions");

const filterToggle = button("⌕", "btn filter-toggle", () => {
  setFilterOpen(!topbar.classList.contains("filter-open"));
});
filterToggle.setAttribute("aria-label", "Filter files");
filterToggle.setAttribute("aria-expanded", "false");

const filterInput = el("input", "filter-input");
filterInput.type = "search";
filterInput.placeholder = "Filter…";
filterInput.setAttribute("aria-label", "Filter files");

const fileInput = el("input", "visually-hidden");
fileInput.type = "file";
fileInput.multiple = true;
fileInput.addEventListener("change", () => {
  if (fileInput.files !== null) {
    void handleFiles(fileInput.files);
  }
  fileInput.value = "";
});

const uploadButton = button("Upload", "btn primary upload-btn", () => {
  fileInput.click();
});
const folderButton = button("New folder", "btn folder-btn", () => {
  void createFolder();
});
topActions.append(filterToggle, filterInput, folderButton, uploadButton);
topbar.append(pathNav, topActions);

const titleEl = el("h1", "title");
const countLine = el("p", "count-line");
const sortSelect = el("select", "sort-select");
sortSelect.setAttribute("aria-label", "Sort files");
for (const [value, label] of [
  ["newest", "Newest"],
  ["name", "Name"],
  ["size", "Size"],
] as const) {
  const option = el("option", undefined, label);
  option.value = value;
  sortSelect.append(option);
}
sortSelect.addEventListener("change", () => {
  sortMode = sortSelect.value as SortMode;
  renderEntries();
});
const sortLabel = el("label", "sort-label");
sortLabel.append(el("span", undefined, "Sort"), sortSelect);
const metaRow = el("div", "meta-row");
metaRow.append(countLine, sortLabel);

const chips = el("nav", "chips");
chips.setAttribute("aria-label", "Folders");

const photos = el("div", "photos");

const docsWrap = el("section", "docs-wrap");
docsWrap.append(el("h2", "docs-title", "Documents"));
const docsList = el("ul", "docs");
docsWrap.append(docsList);

const emptyState = el("div", "empty-state");
emptyState.hidden = true;
const emptyLine = el("p", "empty-line");
emptyLine.append(
  el("span", undefined, "Drop files anywhere or"),
  button("Upload", "btn primary", () => {
    fileInput.click();
  }),
);
const deleteFolderButton = button(
  "Delete this folder",
  "btn delete-folder-btn",
  () => {
    void deleteCurrentFolder();
  },
);
const emptyActions = el("div", "empty-actions");
emptyActions.append(deleteFolderButton);
emptyState.append(
  el("p", "empty-title", "Nothing here yet"),
  emptyLine,
  emptyActions,
);
const noMatch = el("p", "no-match");
noMatch.hidden = true;

const loadMoreButton = button("Load more", "btn load-more", () => {
  void load(true);
});
loadMoreButton.hidden = true;

const main = el("main", "main");
main.append(
  titleEl,
  metaRow,
  chips,
  photos,
  docsWrap,
  emptyState,
  noMatch,
  loadMoreButton,
);

const dropOverlay = el("div", "drop-overlay");
dropOverlay.hidden = true;
dropOverlay.setAttribute("aria-hidden", "true");
const dropText = el("span", undefined, "Drop to upload");
const dropSheet = el("div", "drop-sheet");
dropSheet.append(dropText);
dropOverlay.append(el("div", "drop-frame"), dropSheet);

const tray = el("aside", "tray");
tray.hidden = true;
tray.setAttribute("aria-label", "Uploads");
const traySummary = el("span", "tray-summary");
const trayChevron = el("span", "tray-chevron", "▾");
trayChevron.setAttribute("aria-hidden", "true");
const trayHead = button("Uploads", "tray-head", () => {
  toggleTray();
});
trayHead.setAttribute("aria-expanded", "true");
const trayTitle = el("span", "tray-title", "Uploads");
trayHead.replaceChildren(trayTitle, traySummary, trayChevron);
const trayBody = el("div", "tray-body");
const trayList = el("ul", "tray-list");
trayBody.append(trayList);
tray.append(trayHead, trayBody);

const lightbox = el("section", "lightbox");
lightbox.hidden = true;
lightbox.setAttribute("role", "dialog");
lightbox.setAttribute("aria-modal", "true");
lightbox.setAttribute("aria-label", "Image preview");
const lbImage = el("img", "lb-image");
lbImage.draggable = false;
const lbClose = button("Close", "btn lb-btn lb-close", () => {
  closeLightbox();
});
const lbPrev = button("‹", "lb-btn lb-side lb-prev", () => {
  stepLightbox(-1);
});
lbPrev.setAttribute("aria-label", "Previous image");
const lbNext = button("›", "lb-btn lb-side lb-next", () => {
  stepLightbox(1);
});
lbNext.setAttribute("aria-label", "Next image");
const lbShare = button("Share", "btn lb-btn lb-share", () => {
  const file = displayedImages[lightboxIndex];
  if (file !== undefined) {
    openShare(file, lbShare);
  }
});
const lbName = el("p", "lb-name");
const lbSize = el("span", "lb-meta-part");
const lbDate = el("span", "lb-meta-part");
const lbSub = el("p", "lb-sub");
lbSub.append(lbSize, lbDate);
const lbMeta = el("div", "lb-meta");
lbMeta.append(lbName, lbSub);
const lbDownload = el("a", "btn lb-btn lb-download", "Download");
const lbDelete = button("Delete", "btn lb-btn lb-delete", () => {
  const file = displayedImages[lightboxIndex];
  if (file !== undefined) {
    void deleteFile(file, true);
  }
});
const lbActions = el("div", "lb-actions");
lbActions.append(lbDownload, lbShare, lbDelete);
const lbBar = el("div", "lb-bar");
lbBar.append(lbMeta, lbActions);
lightbox.append(lbImage, lbClose, lbPrev, lbNext, lbBar);
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) {
    closeLightbox();
  }
});

const dialogBackdrop = el("div", "dialog-backdrop");
dialogBackdrop.hidden = true;
const dialogSheet = el("div", "dialog-sheet");
dialogSheet.setAttribute("role", "dialog");
dialogSheet.setAttribute("aria-modal", "true");
dialogSheet.setAttribute("aria-labelledby", "dialog-title");
const dialogTitle = el("h2", "dialog-title");
dialogTitle.id = "dialog-title";
const dialogMessage = el("p", "dialog-message");
const dialogInput = el("input", "dialog-input");
dialogInput.setAttribute("aria-label", "Folder name");
const dialogError = el("p", "dialog-error");
dialogError.hidden = true;
dialogError.setAttribute("role", "alert");
const dialogCancel = button("Cancel", "btn", () => {
  closeDialog(null);
});
const dialogConfirm = button("Confirm", "btn primary dialog-confirm", () => {
  confirmDialogClick();
});
const dialogActions = el("div", "dialog-actions");
dialogActions.append(dialogCancel, dialogConfirm);
dialogSheet.append(
  dialogTitle,
  dialogMessage,
  dialogInput,
  dialogError,
  dialogActions,
);
dialogBackdrop.append(dialogSheet);
dialogBackdrop.addEventListener("click", (event) => {
  if (event.target === dialogBackdrop) {
    closeDialog(null);
  }
});

const sessionBackdrop = el("div", "dialog-backdrop session-backdrop");
sessionBackdrop.hidden = true;
const sessionSheet = el("div", "dialog-sheet");
sessionSheet.setAttribute("role", "alertdialog");
sessionSheet.setAttribute("aria-modal", "true");
sessionSheet.setAttribute("aria-label", "Session expired");
const sessionLogin = button("Log in again", "btn primary", () => {
  location.reload();
});
const sessionActions = el("div", "dialog-actions");
sessionActions.append(sessionLogin);
sessionSheet.append(
  el(
    "p",
    "dialog-message",
    "Your session expired. Log in again to continue.",
  ),
  sessionActions,
);
sessionBackdrop.append(sessionSheet);

const shareBackdrop = el("div", "dialog-backdrop share-backdrop");
shareBackdrop.hidden = true;
const shareSheet = el("div", "dialog-sheet share-sheet");
shareSheet.setAttribute("role", "dialog");
shareSheet.setAttribute("aria-modal", "true");
shareSheet.setAttribute("aria-labelledby", "share-title");
const shareTitle = el("h2", "dialog-title", "Share file");
shareTitle.id = "share-title";
const shareName = el("p", "share-name");
const shareLabel = el("p", "share-label", "Link expires after");
const shareSegmented = el("div", "segmented");
shareSegmented.setAttribute("role", "group");
shareSegmented.setAttribute("aria-label", "Link duration");
const shareOptions = [
  [1, "1 hour"],
  [24, "1 day"],
  [72, "3 days"],
] as const;
const shareButtons: HTMLButtonElement[] = [];
for (const [hours, label] of shareOptions) {
  const option = button(label, "segmented-btn", () => {
    setShareHours(hours);
  });
  option.dataset.hours = String(hours);
  option.setAttribute("aria-pressed", String(hours === 24));
  shareButtons.push(option);
  shareSegmented.append(option);
}
const shareUrl = el("input", "share-url");
shareUrl.type = "text";
shareUrl.readOnly = true;
shareUrl.setAttribute("aria-label", "Share link");
const shareCopy = button("Copy link", "btn primary share-copy", () => {
  void copyShareLink();
});
const shareUrlRow = el("div", "share-url-row");
shareUrlRow.append(shareUrl, shareCopy);
const shareExpires = el("p", "share-expires");
const shareResult = el("div", "share-result");
shareResult.hidden = true;
shareResult.append(shareUrlRow, shareExpires);
const shareNote = el(
  "p",
  "share-note",
  "Anyone with this link can open this file until it expires.",
);
const shareClose = button("Close", "btn", () => {
  closeShare();
});
const shareCreate = button("Create link", "btn primary share-create", () => {
  void createShareLink();
});
const shareActions = el("div", "dialog-actions");
shareActions.append(shareClose, shareCreate);
shareSheet.append(
  shareTitle,
  shareName,
  shareLabel,
  shareSegmented,
  shareResult,
  shareNote,
  shareActions,
);
shareBackdrop.append(shareSheet);
shareBackdrop.addEventListener("click", (event) => {
  if (event.target === shareBackdrop && !shareCreate.disabled) {
    closeShare();
  }
});

const toasts = el("div", "toasts");

root.append(
  topbar,
  fileInput,
  main,
  tray,
  lightbox,
  dialogBackdrop,
  shareBackdrop,
  sessionBackdrop,
  dropOverlay,
  toasts,
);

function currentFolderName(): string {
  const parts = prefix.split("/").filter((part) => part !== "");
  return parts[parts.length - 1] ?? "All files";
}

function hrefFor(target: string): string {
  const url = new URL(location.href);
  if (target === "") {
    url.searchParams.delete("prefix");
  } else {
    url.searchParams.set("prefix", target);
  }
  url.hash = "";
  return `${url.pathname}${url.search}`;
}

function renderHeader(): void {
  const name = currentFolderName();
  titleEl.textContent = name;
  document.title = `${name} — Orbit Drive`;
  pathNav.replaceChildren();
  const rootLink = el("a", "path-link", location.hostname || "All files");
  rootLink.href = hrefFor("");
  rootLink.addEventListener("click", (event) => {
    event.preventDefault();
    navigate("");
  });
  pathNav.append(rootLink);
  let target = "";
  for (const part of prefix.split("/")) {
    if (part === "") {
      continue;
    }
    target += `${part}/`;
    const segment = target;
    pathNav.append(el("span", "path-sep", "/"));
    const link = el("a", "path-link", part);
    link.href = hrefFor(segment);
    link.addEventListener("click", (event) => {
      event.preventDefault();
      navigate(segment);
    });
    pathNav.append(link);
  }
}

function toast(text: string, isError = false): void {
  const node = el("div", isError ? "toast error" : "toast", text);
  node.setAttribute("role", "status");
  const timer = window.setTimeout(() => {
    node.remove();
  }, 3000);
  node.addEventListener("click", () => {
    window.clearTimeout(timer);
    node.remove();
  });
  toasts.append(node);
}

function showSessionExpired(): void {
  if (!sessionBackdrop.hidden) {
    return;
  }
  sessionBackdrop.hidden = false;
  sessionLogin.focus();
}

function folderTarget(folder: string): string {
  const withSlash = folder.endsWith("/") ? folder : `${folder}/`;
  return withSlash.startsWith(prefix) ? withSlash : `${prefix}${withSlash}`;
}

function folderName(folder: string): string {
  const relative = folder.startsWith(prefix)
    ? folder.slice(prefix.length)
    : folder;
  const trimmed = relative.endsWith("/") ? relative.slice(0, -1) : relative;
  const parts = trimmed.split("/").filter((part) => part !== "");
  return parts[parts.length - 1] ?? trimmed;
}

function baseName(key: string): string {
  return key.slice(prefix.length);
}

function visibleEntries(): { folders: string[]; files: FileEntry[] } {
  const q = filter.trim().toLowerCase();
  let visFolders = folders.filter(
    (folder) => q === "" || folderName(folder).toLowerCase().includes(q),
  );
  const visFiles = files.filter(
    (file) => q === "" || baseName(file.key).toLowerCase().includes(q),
  );
  if (sortMode === "name") {
    visFolders = [...visFolders].sort((a, b) =>
      folderName(a).localeCompare(folderName(b), undefined, {
        sensitivity: "base",
        numeric: true,
      }),
    );
    visFiles.sort((a, b) =>
      baseName(a.key).localeCompare(baseName(b.key), undefined, {
        sensitivity: "base",
        numeric: true,
      }),
    );
  } else if (sortMode === "size") {
    visFiles.sort((a, b) => b.size - a.size);
  } else {
    visFiles.sort((a, b) => b.uploaded.localeCompare(a.uploaded));
  }
  return { folders: visFolders, files: visFiles };
}

function badgeText(name: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1) : "";
  return ext !== "" && ext.length <= 6 ? ext.toUpperCase() : "File";
}

let openMenu: HTMLElement | null = null;
let openMenuButton: HTMLButtonElement | null = null;

function closeMenu(returnFocus = false): void {
  if (openMenu !== null) {
    openMenu.hidden = true;
  }
  if (openMenuButton !== null) {
    openMenuButton.setAttribute("aria-expanded", "false");
  }
  openMenu = null;
  if (returnFocus && openMenuButton !== null) {
    openMenuButton.focus();
  }
  openMenuButton = null;
}

function layoutPhotos(): void {
  const tiles = Array.from(
    photos.querySelectorAll<HTMLElement>(".tile"),
  );
  if (window.innerWidth <= 640) {
    for (const tile of tiles) {
      tile.style.width = "";
      tile.style.height = "";
    }
    return;
  }
  const width = photos.clientWidth;
  if (width === 0) {
    return;
  }
  const heights = tiles.map(
    (tile) => aspects.get(tile.dataset.key ?? "") ?? 4 / 3,
  );
  let rowStart = 0;
  let rowAspects = 0;
  const finishRow = (end: number, fill: boolean): void => {
    const count = end - rowStart;
    if (count === 0) {
      return;
    }
    const height = fill
      ? (width - PHOTO_GAP * (count - 1)) / rowAspects
      : PHOTO_TARGET;
    for (let i = rowStart; i < end; i += 1) {
      const tile = tiles[i] as HTMLElement;
      const ar = heights[i] as number;
      tile.style.width = `${Math.floor(ar * height)}px`;
      tile.style.height = `${Math.floor(height)}px`;
    }
    rowStart = end;
    rowAspects = 0;
  };
  for (let i = 0; i < tiles.length; i += 1) {
    rowAspects += heights[i] as number;
    const count = i - rowStart + 1;
    if (rowAspects * PHOTO_TARGET + PHOTO_GAP * (count - 1) >= width) {
      finishRow(i + 1, true);
    }
  }
  finishRow(tiles.length, false);
}

function renderEntries(): void {
  closeMenu();
  const { folders: visFolders, files: visFiles } = visibleEntries();
  const images = visFiles.filter(isImage);
  const docs = visFiles.filter((file) => !isImage(file));
  displayedImages = images;

  if (!loaded) {
    countLine.textContent = "";
  } else {
    const total = visFolders.length + visFiles.length;
    const bytes = visFiles.reduce((sum, file) => sum + file.size, 0);
    countLine.textContent =
      visFiles.length > 0
        ? `${total} ${total === 1 ? "item" : "items"}, ${formatSize(bytes)}`
        : `${total} ${total === 1 ? "item" : "items"}`;
  }
  sortSelect.value = sortMode;

  chips.replaceChildren();
  chips.hidden = visFolders.length === 0;
  for (const folder of visFolders) {
    const target = folderTarget(folder);
    chips.append(
      button(folderName(folder), "chip", () => {
        navigate(target);
      }),
    );
  }
  if (visFolders.length > 0) {
    const plus = button("+", "chip chip-plus", () => {
      void createFolder();
    });
    plus.setAttribute("aria-label", "New folder");
    chips.append(plus);
  }

  photos.replaceChildren();
  photos.hidden = images.length === 0;
  images.forEach((file, index) => {
    const name = baseName(file.key);
    const tile = button("", "tile", () => {
      openLightbox(index, tile);
    });
    tile.dataset.key = file.key;
    tile.setAttribute("aria-label", `View ${name}`);
    const ar = aspects.get(file.key) ?? 4 / 3;
    tile.style.aspectRatio = `${ar}`;
    const img = el("img", "tile-img");
    img.src = fileUrl(file.key);
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("load", () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const ratio = img.naturalWidth / img.naturalHeight;
        aspects.set(file.key, ratio);
        tile.style.aspectRatio = `${ratio}`;
        layoutPhotos();
      }
    });
    tile.append(img, el("span", "tile-caption", name));
    photos.append(tile);
  });

  docsList.replaceChildren();
  docsWrap.hidden = docs.length === 0;
  for (const file of docs) {
    const name = baseName(file.key);
    const row = el("li", "doc-row");
    const link = el("a", "doc-name", name);
    link.href = fileUrl(file.key);
    link.download = name;

    const menuWrap = el("div", "menu-wrap");
    const menuButton = button("⋯", "menu-btn", () => {
      if (openMenuButton === menuButton) {
        closeMenu();
        return;
      }
      closeMenu();
      menu.hidden = false;
      menuButton.setAttribute("aria-expanded", "true");
      openMenu = menu;
      openMenuButton = menuButton;
    });
    menuButton.setAttribute("aria-label", `More actions for ${name}`);
    menuButton.setAttribute("aria-haspopup", "menu");
    menuButton.setAttribute("aria-expanded", "false");
    const menu = el("div", "menu");
    menu.hidden = true;
    menu.setAttribute("role", "menu");
    const shareItem = button("Share", "menu-item", () => {
      closeMenu();
      openShare(file, menuButton);
    });
    shareItem.setAttribute("role", "menuitem");
    const downloadItem = el("a", "menu-item", "Download");
    downloadItem.href = fileUrl(file.key);
    downloadItem.download = name;
    downloadItem.setAttribute("role", "menuitem");
    downloadItem.addEventListener("click", () => {
      closeMenu();
    });
    const deleteItem = button("Delete", "menu-item menu-danger", () => {
      closeMenu();
      void deleteFile(file, false);
    });
    deleteItem.setAttribute("role", "menuitem");
    menu.append(shareItem, downloadItem, deleteItem);
    menuWrap.append(menuButton, menu);

    const metaWrap = el("span", "doc-meta-wrap");
    metaWrap.append(
      el("span", "doc-meta doc-size", formatSize(file.size)),
      el("span", "doc-meta doc-date", formatDate(file.uploaded)),
    );
    row.append(el("span", "badge", badgeText(name)), link, metaWrap, menuWrap);
    docsList.append(row);
  }

  const anyAtAll = folders.length + files.length > 0;
  emptyState.hidden = !loaded || anyAtAll;
  deleteFolderButton.hidden = prefix === "";
  noMatch.hidden = !loaded || !anyAtAll || visFolders.length + visFiles.length > 0;
  if (!noMatch.hidden) {
    noMatch.textContent = `Nothing matches "${filter.trim()}"`;
  }
  loadMoreButton.hidden = cursor === undefined;
  requestAnimationFrame(layoutPhotos);
}

async function load(append: boolean): Promise<void> {
  try {
    const result =
      append && cursor !== undefined
        ? await list(prefix, cursor)
        : await list(prefix);
    if (append) {
      const seen = new Set(files.map((file) => file.key));
      for (const file of result.files) {
        if (!seen.has(file.key)) {
          files.push(file);
        }
      }
      for (const folder of result.folders) {
        if (!folders.includes(folder)) {
          folders.push(folder);
        }
      }
    } else {
      folders = result.folders;
      files = result.files;
      knownNames.clear();
    }
    for (const file of files) {
      knownNames.add(baseName(file.key));
    }
    cursor = result.cursor;
  } catch (error) {
    if (isSessionExpired(error)) {
      showSessionExpired();
    } else {
      toast(`Couldn't load files: ${errorMessage(error)}`, true);
    }
  } finally {
    loaded = true;
    renderHeader();
    renderEntries();
  }
}

function navigate(nextPrefix: string): void {
  prefix = nextPrefix;
  filter = "";
  filterInput.value = "";
  knownNames.clear();
  loaded = false;
  closeMenu();
  setFilterOpen(false);
  history.pushState(null, "", hrefFor(nextPrefix));
  renderHeader();
  countLine.textContent = "";
  void load(false);
}

let dialogResolve: ((value: string | null) => void) | null = null;
let dialogValidate: ((value: string) => string | null) | null = null;
let dialogHasInput = false;
let dialogReturnFocus: HTMLElement | null = null;

function openDialog(options: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  inputLabel?: string;
  validate?: (value: string) => string | null;
}): Promise<string | null> {
  dialogTitle.textContent = options.title;
  dialogMessage.textContent = options.message;
  dialogMessage.hidden = options.message === "";
  dialogInput.hidden = options.inputLabel === undefined;
  dialogInput.setAttribute(
    "aria-label",
    options.inputLabel ?? "Folder name",
  );
  dialogInput.value = "";
  dialogError.hidden = true;
  dialogError.textContent = "";
  dialogConfirm.textContent = options.confirmLabel;
  dialogConfirm.classList.toggle("danger", options.danger === true);
  dialogConfirm.classList.toggle("primary", options.danger !== true);
  dialogHasInput = options.inputLabel !== undefined;
  dialogValidate = options.validate ?? null;
  dialogReturnFocus =
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
  dialogBackdrop.hidden = false;
  if (dialogHasInput) {
    dialogInput.focus();
    dialogInput.select();
  } else {
    dialogCancel.focus();
  }
  return new Promise<string | null>((resolve) => {
    dialogResolve = resolve;
  });
}

function closeDialog(value: string | null): void {
  if (dialogResolve === null) {
    return;
  }
  dialogBackdrop.hidden = true;
  const resolve = dialogResolve;
  dialogResolve = null;
  dialogValidate = null;
  resolve(value);
  if (dialogReturnFocus !== null && dialogReturnFocus.isConnected) {
    dialogReturnFocus.focus();
  }
  dialogReturnFocus = null;
}

function confirmDialogClick(): void {
  if (!dialogHasInput) {
    closeDialog("");
    return;
  }
  const value = dialogInput.value;
  const error = dialogValidate !== null ? dialogValidate(value) : null;
  dialogError.hidden = error === null;
  dialogError.textContent = error ?? "";
  if (error !== null) {
    dialogInput.focus();
    return;
  }
  closeDialog(value);
}

dialogInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    confirmDialogClick();
  }
});

function setFilterOpen(open: boolean): void {
  topbar.classList.toggle("filter-open", open);
  filterToggle.setAttribute("aria-expanded", String(open));
  if (open) {
    filterInput.focus();
    filterInput.select();
  }
}

let shareKey = "";
let shareHours = 24;
let shareReturnFocus: HTMLElement | null = null;

function setShareHours(hours: number): void {
  shareHours = hours;
  for (const option of shareButtons) {
    option.setAttribute(
      "aria-pressed",
      String(Number(option.dataset.hours) === hours),
    );
  }
}

function openShare(file: FileEntry, opener: HTMLElement): void {
  shareKey = file.key;
  shareName.textContent = baseName(file.key);
  setShareHours(24);
  shareResult.hidden = true;
  shareUrl.value = "";
  shareExpires.textContent = "";
  shareCreate.disabled = false;
  shareCreate.textContent = "Create link";
  shareReturnFocus = opener;
  shareBackdrop.hidden = false;
  shareCreate.focus();
}

function closeShare(): void {
  if (shareBackdrop.hidden) {
    return;
  }
  shareBackdrop.hidden = true;
  shareKey = "";
  if (shareReturnFocus !== null && shareReturnFocus.isConnected) {
    shareReturnFocus.focus();
  }
  shareReturnFocus = null;
}

async function createShareLink(): Promise<void> {
  if (shareKey === "" || shareCreate.disabled) {
    return;
  }
  shareCreate.disabled = true;
  shareCreate.textContent = "Creating…";
  try {
    const result = await share(shareKey, shareHours);
    shareUrl.value = result.url;
    shareExpires.textContent = `Expires ${formatDateTime(result.expires)}`;
    shareResult.hidden = false;
    shareUrl.focus();
    shareUrl.select();
  } catch (error) {
    if (isSessionExpired(error)) {
      closeShare();
      showSessionExpired();
    } else {
      toast(`Couldn't create share link: ${errorMessage(error)}`, true);
    }
  } finally {
    shareCreate.disabled = false;
    shareCreate.textContent = "Create link";
  }
}

async function copyShareLink(): Promise<void> {
  const url = shareUrl.value;
  if (url === "") {
    return;
  }
  let copied = false;
  try {
    await navigator.clipboard.writeText(url);
    copied = true;
  } catch {
    shareUrl.focus();
    shareUrl.select();
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
  }
  if (copied) {
    toast("Link copied");
  }
}

async function createFolder(): Promise<void> {
  const value = await openDialog({
    title: "New folder",
    message: "Folders hold photos and documents in this drive.",
    confirmLabel: "Create",
    inputLabel: "Folder name",
    validate: (raw) => {
      const name = raw.trim();
      if (name === "") {
        return "Enter a folder name.";
      }
      if (name === "." || name === ".." || name.includes("/")) {
        return "Folder name cannot be . or .. or contain /.";
      }
      return null;
    },
  });
  if (value === null) {
    return;
  }
  const name = value.trim();
  try {
    await makeFolder(`${prefix}${name}/`);
    toast("Folder created");
    await load(false);
  } catch (error) {
    if (isSessionExpired(error)) {
      showSessionExpired();
    } else {
      toast(`Couldn't create folder: ${errorMessage(error)}`, true);
    }
  }
}

async function deleteCurrentFolder(): Promise<void> {
  if (prefix === "") {
    return;
  }
  const name = currentFolderName();
  const answer = await openDialog({
    title: `Delete ${name}?`,
    message: "This folder is empty and will be deleted.",
    confirmLabel: "Delete folder",
    danger: true,
  });
  if (answer === null) {
    return;
  }
  const parent = prefix
    .split("/")
    .filter((part) => part !== "")
    .slice(0, -1)
    .map((part) => `${part}/`)
    .join("");
  try {
    await removeFolder(prefix);
    toast(`Deleted ${name}`);
    navigate(parent);
  } catch (error) {
    if (isSessionExpired(error)) {
      showSessionExpired();
    } else if (errorMessage(error) === "Folder is not empty") {
      toast("Folder is not empty", true);
    } else {
      toast(`Couldn't delete ${name}: ${errorMessage(error)}`, true);
    }
  }
}

async function deleteFile(
  file: FileEntry,
  fromLightbox: boolean,
): Promise<void> {
  const name = baseName(file.key);
  const answer = await openDialog({
    title: `Delete ${name}?`,
    message: "This cannot be undone.",
    confirmLabel: "Delete",
    danger: true,
  });
  if (answer === null) {
    return;
  }
  try {
    await remove(file.key);
    if (fromLightbox) {
      closeLightbox(true);
    }
    toast(`Deleted ${name}`);
    await load(false);
  } catch (error) {
    if (isSessionExpired(error)) {
      showSessionExpired();
    } else {
      toast(`Couldn't delete ${name}: ${errorMessage(error)}`, true);
    }
  }
}

let trayTimer: number | undefined;

function setTrayExpanded(expanded: boolean): void {
  trayBody.hidden = !expanded;
  trayHead.setAttribute("aria-expanded", String(expanded));
}

function toggleTray(): void {
  setTrayExpanded(trayBody.hidden);
}

function addUploadRow(name: string): {
  row: HTMLLIElement;
  bar: HTMLDivElement;
  status: HTMLSpanElement;
} {
  const row = el("li", "tray-row");
  const bar = el("div", "progress-bar");
  const track = el("div", "progress");
  track.append(bar);
  const status = el("span", "tray-status", "Queued");
  row.append(el("span", "tray-name", name), track, status);
  trayList.append(row);
  tray.hidden = false;
  setTrayExpanded(true);
  return { row, bar, status };
}

type UploadOutcome = "done" | "failed" | "skipped" | "expired";

async function uploadOne(
  file: File,
  targetPrefix: string,
  row: HTMLLIElement,
  bar: HTMLDivElement,
  status: HTMLSpanElement,
): Promise<UploadOutcome> {
  if (knownNames.has(file.name)) {
    const answer = await openDialog({
      title: `Overwrite ${file.name}?`,
      message: `"${file.name}" already exists in this folder.`,
      confirmLabel: "Overwrite",
    });
    if (answer === null) {
      status.textContent = "Skipped";
      return "skipped";
    }
  }
  try {
    await upload(`${targetPrefix}${file.name}`, file, (fraction) => {
      const percent = Math.round(fraction * 100);
      bar.style.width = `${percent}%`;
      status.textContent = `Uploading ${percent}%`;
    });
    bar.style.width = "100%";
    status.textContent = "Done";
    knownNames.add(file.name);
    return "done";
  } catch (error) {
    if (isSessionExpired(error)) {
      status.textContent = "Session expired";
      status.classList.add("status-error");
      row.classList.add("failed");
      showSessionExpired();
      return "expired";
    }
    const message = errorMessage(error);
    status.textContent =
      message === "Upload failed: network error"
        ? message
        : `Failed: ${message}`;
    status.classList.add("status-error");
    row.classList.add("failed");
    return "failed";
  }
}

async function handleFiles(incoming: FileList | File[]): Promise<void> {
  const incomingFiles = Array.from(incoming);
  if (incomingFiles.length === 0) {
    return;
  }
  if (trayTimer !== undefined) {
    window.clearTimeout(trayTimer);
    trayTimer = undefined;
  }
  traySummary.textContent = "";
  let uploaded = 0;
  let failed = 0;
  let expired = false;

  for (const file of incomingFiles) {
    const { row, bar, status } = addUploadRow(file.name);
    if (file.size > MAX_UPLOAD_BYTES) {
      status.textContent = "Too large, over 100 MB, not uploaded";
      status.classList.add("status-error");
      row.classList.add("failed");
      failed += 1;
      continue;
    }
    const targetPrefix = prefix;
    const retryButton = el("button", "btn retry-btn", "Retry");
    retryButton.type = "button";
    retryButton.hidden = true;
    retryButton.addEventListener("click", async () => {
      if (trayTimer !== undefined) {
        window.clearTimeout(trayTimer);
        trayTimer = undefined;
      }
      retryButton.hidden = true;
      row.classList.remove("failed");
      status.classList.remove("status-error");
      bar.style.width = "0%";
      status.textContent = "Queued";
      const outcome = await uploadOne(file, targetPrefix, row, bar, status);
      if (outcome === "done") {
        uploaded += 1;
        traySummary.textContent = `Uploaded ${uploaded} ${uploaded === 1 ? "file" : "files"}`;
        await load(false);
      } else if (outcome === "failed") {
        retryButton.hidden = false;
      }
    });
    row.append(retryButton);
    const outcome = await uploadOne(file, targetPrefix, row, bar, status);
    if (outcome === "done") {
      uploaded += 1;
    } else if (outcome === "failed") {
      failed += 1;
      retryButton.hidden = false;
    } else if (outcome === "expired") {
      expired = true;
      break;
    }
  }

  if (expired) {
    traySummary.textContent = "Session expired";
    return;
  }
  traySummary.textContent =
    uploaded > 0
      ? `Uploaded ${uploaded} ${uploaded === 1 ? "file" : "files"}`
      : "Nothing uploaded";
  if (uploaded > 0) {
    await load(false);
  }
  if (uploaded > 0 && failed === 0) {
    trayTimer = window.setTimeout(() => {
      setTrayExpanded(false);
      trayTimer = undefined;
    }, 4000);
  }
}

let lightboxIndex = -1;
let lightboxOpen = false;
let lightboxOpener: HTMLElement | null = null;
let lightboxWasOverflow = "";

function renderLightbox(): void {
  const file = displayedImages[lightboxIndex];
  if (file === undefined) {
    return;
  }
  const name = baseName(file.key);
  lbImage.src = fileUrl(file.key);
  lbImage.alt = name;
  lbName.textContent = name;
  lbSize.textContent = formatSize(file.size);
  lbDate.textContent = formatDate(file.uploaded);
  lbDownload.href = fileUrl(file.key);
  lbDownload.download = name;
  lbDelete.disabled = false;
  const many = displayedImages.length > 1;
  lbPrev.disabled = !many;
  lbNext.disabled = !many;
}

function openLightbox(index: number, opener: HTMLElement): void {
  if (displayedImages.length === 0) {
    return;
  }
  lightboxIndex = Math.min(Math.max(index, 0), displayedImages.length - 1);
  lightboxOpener = opener;
  lightboxOpen = true;
  renderLightbox();
  lightbox.hidden = false;
  lightboxWasOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  requestAnimationFrame(() => {
    lightbox.classList.add("visible");
  });
  lbClose.focus();
}

function closeLightbox(immediate = false): void {
  if (!lightboxOpen) {
    return;
  }
  lightboxOpen = false;
  lightbox.classList.remove("visible");
  document.body.style.overflow = lightboxWasOverflow;
  const opener = lightboxOpener;
  lightboxOpener = null;
  lightboxIndex = -1;
  const finish = (): void => {
    if (lightboxOpen) {
      return;
    }
    lightbox.hidden = true;
    lbImage.removeAttribute("src");
    if (opener !== null && opener.isConnected) {
      opener.focus();
    } else {
      filterInput.focus();
    }
  };
  if (immediate) {
    finish();
  } else {
    window.setTimeout(finish, 150);
  }
}

function stepLightbox(step: number): void {
  if (!lightboxOpen || displayedImages.length === 0) {
    return;
  }
  const count = displayedImages.length;
  lightboxIndex = (lightboxIndex + step + count) % count;
  renderLightbox();
}

let touchStartX: number | null = null;
lightbox.addEventListener(
  "touchstart",
  (event) => {
    touchStartX = event.changedTouches[0]?.clientX ?? null;
  },
  { passive: true },
);
lightbox.addEventListener(
  "touchend",
  (event) => {
    if (touchStartX === null) {
      return;
    }
    const endX = event.changedTouches[0]?.clientX ?? touchStartX;
    const delta = endX - touchStartX;
    touchStartX = null;
    if (delta <= -50) {
      stepLightbox(1);
    } else if (delta >= 50) {
      stepLightbox(-1);
    }
  },
  { passive: true },
);

filterInput.addEventListener("input", () => {
  filter = filterInput.value;
  renderEntries();
});

document.addEventListener("pointerdown", (event) => {
  if (
    openMenu !== null &&
    event.target instanceof Node &&
    !openMenu.parentElement?.contains(event.target)
  ) {
    closeMenu();
  }
});

document.addEventListener("keydown", (event: KeyboardEvent) => {
  if (!sessionBackdrop.hidden) {
    if (event.key === "Tab") {
      event.preventDefault();
      sessionLogin.focus();
    }
    return;
  }
  if (dialogResolve !== null) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeDialog(null);
    } else if (event.key === "Tab") {
      trapTab(event, dialogSheet);
    }
    return;
  }
  if (!shareBackdrop.hidden) {
    if (event.key === "Escape" && !shareCreate.disabled) {
      event.preventDefault();
      closeShare();
    } else if (event.key === "Tab") {
      trapTab(event, shareSheet);
    }
    return;
  }
  if (lightboxOpen) {
    if (event.key === "Escape") {
      event.preventDefault();
      closeLightbox();
    } else if (event.key === "ArrowLeft") {
      stepLightbox(-1);
    } else if (event.key === "ArrowRight") {
      stepLightbox(1);
    } else if (event.key === "Tab") {
      trapTab(event, lightbox);
    }
    return;
  }
  if (event.key === "Escape" && openMenu !== null) {
    event.preventDefault();
    closeMenu(true);
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return;
  }
  const target = event.target;
  const inField =
    target instanceof HTMLElement &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable);
  if (inField) {
    return;
  }
  if (event.key === "/") {
    event.preventDefault();
    setFilterOpen(true);
  } else if (event.key === "u") {
    event.preventDefault();
    fileInput.click();
  }
});

let dragDepth = 0;
function setDropVisible(visible: boolean): void {
  if (visible) {
    dropText.textContent = `Drop to upload to ${currentFolderName()}`;
  }
  dropOverlay.hidden = !visible;
}

window.addEventListener("dragenter", (event) => {
  if (event.dataTransfer?.types.includes("Files")) {
    event.preventDefault();
    dragDepth += 1;
    setDropVisible(true);
  }
});
window.addEventListener("dragover", (event) => {
  event.preventDefault();
});
window.addEventListener("dragleave", () => {
  dragDepth -= 1;
  if (dragDepth <= 0) {
    dragDepth = 0;
    setDropVisible(false);
  }
});
window.addEventListener("drop", (event) => {
  event.preventDefault();
  dragDepth = 0;
  setDropVisible(false);
  if (event.dataTransfer !== null && event.dataTransfer.files.length > 0) {
    void handleFiles(event.dataTransfer.files);
  }
});
window.addEventListener("dragend", () => {
  dragDepth = 0;
  setDropVisible(false);
});

window.addEventListener("resize", layoutPhotos);
window.addEventListener("popstate", () => {
  prefix = prefixFromUrl();
  filter = "";
  filterInput.value = "";
  knownNames.clear();
  loaded = false;
  closeMenu();
  setFilterOpen(false);
  renderHeader();
  countLine.textContent = "";
  void load(false);
});

renderHeader();
renderEntries();
void load(false);
