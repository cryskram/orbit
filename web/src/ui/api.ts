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

function statusError(status: number, statusText: string): Error {
  const text = statusText.trim();
  return new Error(
    text ? `Request failed (${status}): ${text}` : `Request failed (${status})`,
  );
}

async function request(url: string, init: RequestInit): Promise<Response> {
  const response = await fetch(url, init);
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
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
      } else {
        reject(statusError(xhr.status, xhr.statusText));
      }
    };
    xhr.onerror = (): void => {
      reject(new Error("Upload failed: network error"));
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
    },
  );
  if (response.status === 409) {
    throw new Error("Folder is not empty");
  }
  if (!response.ok) {
    throw statusError(response.status, response.statusText);
  }
}

export function fileUrl(key: string): string {
  return `/api/file?key=${encodeURIComponent(key)}`;
}
