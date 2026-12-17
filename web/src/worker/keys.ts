const encoder = new TextEncoder();

export function validKey(key: string): boolean {
  if (key.length === 0 || encoder.encode(key).length > 1024) {
    return false;
  }
  return key
    .split("/")
    .every((segment) => segment !== "" && segment !== "..");
}

export function validPrefix(prefix: string): boolean {
  if (prefix === "") {
    return true;
  }
  return prefix.endsWith("/") && validKey(prefix.slice(0, -1));
}
