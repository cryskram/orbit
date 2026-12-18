export const MAX_UPLOAD_BYTES = 104857600;

type FileEntry = {
  key: string;
  size: number;
  uploaded: string;
  type: string;
};

type ListResult = {
  folders: string[];
  files: FileEntry[];
  cursor?: string;
};

export class SessionExpiredError extends Error {
  constructor() {
    super("Session expired");
    this.name = "SessionExpiredError";
  }
}

export function isSessionExpired(error: unknown): boolean {
  return error instanceof SessionExpiredError;
}

function isExpiredResponse(response: Response): boolean {
  return (
    response.type === "opaqueredirect" ||
    response.status === 401 ||
    response.status === 403 ||
    (response.status >= 300 && response.status < 400)
  );
}

function statusError(status: number, statusText: string): Error {
  const text = statusText.trim();
  return new Error(
    text ? `Request failed (${status}): ${text}` : `Request failed (${status})`,
  );
}

async function request(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, { ...init, redirect: "manual" });
  if (isExpiredResponse(response)) {
    throw new SessionExpiredError();
  }
  if (!response.ok) {
    throw statusError(response.status, response.statusText);
  }
  return response;
}

export async function list(
  prefix: string,
  cursor?: string,
): Promise<ListResult> {
  let url = `/api/list?prefix=${encodeURIComponent(prefix)}`;
  if (cursor !== undefined) {
    url += `&cursor=${encodeURIComponent(cursor)}`;
  }
  const response = await request(url, { method: "GET" });
  return (await response.json()) as ListResult;
}

async function probeSessionExpired(): Promise<boolean> {
  try {
    const response = await fetch("/api/health", { redirect: "manual" });
    return (
      response.type === "opaqueredirect" ||
      response.status === 401 ||
      response.status === 403
    );
  } catch {
    return false;
  }
}

function rejectAfterProbe(reject: (error: Error) => void): void {
  void probeSessionExpired().then((expired) => {
    reject(
      expired
        ? new SessionExpiredError()
        : new Error("Upload failed: network error"),
    );
  });
}

export function upload(
  key: string,
  file: File,
  onProgress: (fraction: number) => void,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", `/api/file?key=${encodeURIComponent(key)}`, true);
    xhr.setRequestHeader("X-Orbit", "1");
    xhr.setRequestHeader(
      "Content-Type",
      file.type || "application/octet-stream",
    );
    xhr.upload.onprogress = (event: ProgressEvent<EventTarget>): void => {
      onProgress(event.lengthComputable ? event.loaded / event.total : 0);
    };
    xhr.onload = (): void => {
      if (xhr.status === 0) {
        rejectAfterProbe(reject);
      } else if (
        xhr.status === 401 ||
        xhr.status === 403 ||
        (xhr.status >= 300 && xhr.status < 400)
      ) {
        reject(new SessionExpiredError());
      } else if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(statusError(xhr.status, xhr.statusText));
      }
    };
    xhr.onerror = (): void => {
      rejectAfterProbe(reject);
    };
    xhr.onabort = (): void => {
      reject(new Error("Upload cancelled"));
    };
    xhr.send(file);
  });
}

export async function remove(key: string): Promise<void> {
  await request(`/api/file?key=${encodeURIComponent(key)}`, {
    method: "DELETE",
    headers: { "X-Orbit": "1" },
  });
}

export async function makeFolder(prefix: string): Promise<void> {
  await request(`/api/folder?prefix=${encodeURIComponent(prefix)}`, {
    method: "POST",
    headers: { "X-Orbit": "1" },
  });
}

export async function removeFolder(prefix: string): Promise<void> {
  const response = await fetch(
    `/api/folder?prefix=${encodeURIComponent(prefix)}`,
    {
      method: "DELETE",
      headers: { "X-Orbit": "1" },
      redirect: "manual",
    },
  );
  if (isExpiredResponse(response)) {
    throw new SessionExpiredError();
  }
  if (response.status === 409) {
    throw new Error("Folder is not empty");
  }
  if (!response.ok) {
    throw statusError(response.status, response.statusText);
  }
}

export async function share(
  key: string,
  hours: number,
): Promise<{ url: string; expires: string }> {
  const response = await request(
    `/api/share?key=${encodeURIComponent(key)}&hours=${hours}`,
    { method: "POST", headers: { "X-Orbit": "1" } },
  );
  return (await response.json()) as { url: string; expires: string };
}

export function fileUrl(key: string): string {
  return `/api/file?key=${encodeURIComponent(key)}`;
}
