import {
  MAX_UPLOAD_BYTES,
  fileUrl,
  list,
  makeFolder,
  remove,
  removeFolder,
  upload,
} from "./api";
import "./style.css";

type FileEntry = {
  key: string;
  size: number;
  uploaded: string;
  type: string;
};

const IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
]);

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

const root = document.getElementById("app");
if (root === null) {
  throw new Error("Missing #app element");
}

let prefix = "";
let folders: string[] = [];
let files: FileEntry[] = [];
let cursor: string | undefined;
const knownNames = new Set<string>();

const header = el("header", "header");
header.append(el("h1", "title", "Orbit Drive"));
const breadcrumb = el("nav", "breadcrumb");
breadcrumb.setAttribute("aria-label", "Breadcrumb");
header.append(breadcrumb);

const toolbar = el("div", "toolbar");
const uploadButton = button("Upload", "btn primary", () => {
  fileInput.click();
});
const folderButton = button("New folder", "btn", () => {
  void createFolder();
});
toolbar.append(uploadButton, folderButton, el("span", "hint", "or drag & drop files anywhere"));

const fileInput = el("input", "visually-hidden");
fileInput.type = "file";
fileInput.multiple = true;
fileInput.addEventListener("change", () => {
  if (fileInput.files !== null) {
    void handleFiles(fileInput.files);
  }
  fileInput.value = "";
});

const message = el("p", "message");
message.setAttribute("role", "status");
message.setAttribute("aria-live", "polite");

const uploadsBox = el("div", "uploads");
uploadsBox.hidden = true;
uploadsBox.append(el("h2", "uploads-title", "Uploads"));
const uploadsList = el("ul", "uploads-list");
uploadsBox.append(uploadsList);

const entriesList = el("ul", "entries");
const loadMoreButton = button("Load more", "btn load-more", () => {
  void load(true);
});
loadMoreButton.hidden = true;

const overlay = el("div", "overlay");
overlay.hidden = true;
overlay.setAttribute("role", "dialog");
overlay.setAttribute("aria-modal", "true");
const overlayImage = el("img", "overlay-image");
const overlayCaption = el("p", "overlay-caption");
overlay.append(overlayImage, overlayCaption, button("Close", "btn overlay-close", closePreview));
overlay.addEventListener("click", closePreview);

root.append(header, toolbar, fileInput, message, uploadsBox, entriesList, loadMoreButton, overlay);

function setMessage(text: string, isError = false): void {
  message.textContent = text;
  message.classList.toggle("error", isError);
  message.hidden = text === "";
}

function breadcrumbSegments(): { name: string; target: string }[] {
  const segments: { name: string; target: string }[] = [];
  let target = "";
  for (const part of prefix.split("/")) {
    if (part === "") {
      continue;
    }
    target += `${part}/`;
    segments.push({ name: part, target });
  }
  return segments;
}

function renderBreadcrumb(): void {
  breadcrumb.replaceChildren();
  const rootButton = button("Drive", "crumb", () => navigate(""));
  breadcrumb.append(rootButton);
  for (const segment of breadcrumbSegments()) {
    breadcrumb.append(el("span", "crumb-sep", "›"));
    const target = segment.target;
    breadcrumb.append(
      button(segment.name, "crumb", () => navigate(target)),
    );
  }
}

function folderTarget(folder: string): string {
  const withSlash = folder.endsWith("/") ? folder : `${folder}/`;
  return withSlash.startsWith(prefix) ? withSlash : `${prefix}${withSlash}`;
}

function folderName(folder: string): string {
  const relative = folder.startsWith(prefix) ? folder.slice(prefix.length) : folder;
  const trimmed = relative.endsWith("/") ? relative.slice(0, -1) : relative;
  const parts = trimmed.split("/").filter((part) => part !== "");
  return parts[parts.length - 1] ?? trimmed;
}

function baseName(key: string): string {
  return key.slice(prefix.length);
}

function renderEntries(): void {
  entriesList.replaceChildren();
  if (folders.length === 0 && files.length === 0) {
    entriesList.append(el("li", "empty", "Nothing here yet."));
  }

  for (const folder of folders) {
    const target = folderTarget(folder);
    const row = el("li", "entry folder");
    row.append(el("span", "icon", "📁"));
    row.append(
      button(folderName(folder), "entry-name link", () => navigate(target)),
    );
    row.append(
      button("Delete", "btn danger", () => {
        void deleteFolder(target, folderName(folder));
      }),
    );
    entriesList.append(row);
  }

  for (const file of files) {
    const name = baseName(file.key);
    const row = el("li", "entry file");
    const isImage = IMAGE_TYPES.has(file.type);
    if (isImage) {
      const thumbButton = button("", "thumb-btn", () => openPreview(file));
      thumbButton.setAttribute("aria-label", `Preview ${name}`);
      const thumb = el("img", "thumb");
      thumb.src = fileUrl(file.key);
      thumb.alt = name;
      thumb.loading = "lazy";
      thumbButton.append(thumb);
      row.append(thumbButton);
      row.append(button(name, "entry-name link", () => openPreview(file)));
    } else {
      row.append(el("span", "icon", "📄"));
      const link = el("a", "entry-name link", name);
      link.href = fileUrl(file.key);
      link.download = name;
      row.append(link);
    }
    row.append(
      el(
        "span",
        "entry-meta",
        `${formatSize(file.size)} · ${formatDate(file.uploaded)}`,
      ),
    );
    row.append(
      button("Delete", "btn danger", () => {
        void deleteFile(file.key, name);
      }),
    );
    entriesList.append(row);
  }

  loadMoreButton.hidden = cursor === undefined;
}

async function load(append: boolean): Promise<void> {
  try {
    const result = append && cursor !== undefined ? await list(prefix, cursor) : await list(prefix);
    if (append) {
      folders.push(...result.folders);
      files.push(...result.files);
    } else {
      folders = result.folders;
      files = result.files;
      knownNames.clear();
    }
    for (const file of files) {
      knownNames.add(baseName(file.key));
    }
    cursor = result.cursor;
    renderBreadcrumb();
    renderEntries();
  } catch (error) {
    setMessage(errorMessage(error), true);
  }
}

function navigate(nextPrefix: string): void {
  prefix = nextPrefix;
  knownNames.clear();
  setMessage("");
  renderBreadcrumb();
  void load(false);
}

async function deleteFile(key: string, name: string): Promise<void> {
  if (!window.confirm(`Delete "${name}"?`)) {
    return;
  }
  try {
    await remove(key);
    await load(false);
  } catch (error) {
    setMessage(errorMessage(error), true);
  }
}

async function deleteFolder(folderPrefix: string, name: string): Promise<void> {
  if (!window.confirm(`Delete folder "${name}"?`)) {
    return;
  }
  try {
    await removeFolder(folderPrefix);
    await load(false);
  } catch (error) {
    setMessage(errorMessage(error), true);
  }
}

async function createFolder(): Promise<void> {
  const answer = window.prompt("New folder name");
  if (answer === null) {
    return;
  }
  const name = answer.trim().replace(/\/+$/, "");
  if (name === "" || name === "." || name === ".." || name.includes("/")) {
    setMessage("Folder name cannot be empty or contain /.", true);
    return;
  }
  try {
    await makeFolder(`${prefix}${name}/`);
    await load(false);
  } catch (error) {
    setMessage(errorMessage(error), true);
  }
}

function addUploadRow(name: string): {
  row: HTMLLIElement;
  bar: HTMLDivElement;
  status: HTMLSpanElement;
} {
  const row = el("li", "upload-row");
  const bar = el("div", "progress-bar");
  const track = el("div", "progress");
  track.append(bar);
  const status = el("span", "upload-status", "Queued");
  row.append(el("span", "upload-name", name), track, status);
  uploadsList.append(row);
  uploadsBox.hidden = false;
  return { row, bar, status };
}

async function handleFiles(incoming: FileList | File[]): Promise<void> {
  const incomingFiles = Array.from(incoming);
  if (incomingFiles.length === 0) {
    return;
  }
  setMessage("");
  let uploadedAny = false;

  for (const file of incomingFiles) {
    const { row, bar, status } = addUploadRow(file.name);
    if (file.size > MAX_UPLOAD_BYTES) {
      status.textContent = "Too large (over 100 MB) — not uploaded";
      row.classList.add("failed");
      continue;
    }
    if (
      knownNames.has(file.name) &&
      !window.confirm(`"${file.name}" already exists. Overwrite it?`)
    ) {
      status.textContent = "Skipped";
      continue;
    }
    try {
      await upload(`${prefix}${file.name}`, file, (fraction) => {
        const percent = Math.round(fraction * 100);
        bar.style.width = `${percent}%`;
        status.textContent = `Uploading ${percent}%`;
      });
      bar.style.width = "100%";
      status.textContent = "Done";
      knownNames.add(file.name);
      uploadedAny = true;
    } catch (error) {
      status.textContent = `Failed: ${errorMessage(error)}`;
      row.classList.add("failed");
    }
  }

  if (uploadedAny) {
    await load(false);
  }
}

function openPreview(file: FileEntry): void {
  overlayImage.src = fileUrl(file.key);
  overlayImage.alt = baseName(file.key);
  overlayCaption.textContent = baseName(file.key);
  overlay.hidden = false;
}

function closePreview(): void {
  overlay.hidden = true;
  overlayImage.removeAttribute("src");
}

document.addEventListener("keydown", (event: KeyboardEvent) => {
  if (event.key === "Escape" && !overlay.hidden) {
    closePreview();
  }
});

window.addEventListener("dragenter", (event: DragEvent) => {
  event.preventDefault();
});
window.addEventListener("dragover", (event: DragEvent) => {
  event.preventDefault();
  document.body.classList.add("drag-over");
});
window.addEventListener("dragleave", (event: DragEvent) => {
  if (event.relatedTarget === null) {
    document.body.classList.remove("drag-over");
  }
});
window.addEventListener("drop", (event: DragEvent) => {
  event.preventDefault();
  document.body.classList.remove("drag-over");
  if (event.dataTransfer !== null && event.dataTransfer.files.length > 0) {
    void handleFiles(event.dataTransfer.files);
  }
});

renderBreadcrumb();
renderEntries();
setMessage("");
void load(false);
