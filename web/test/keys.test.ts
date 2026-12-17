import { describe, expect, it } from "vitest";
import { validKey, validPrefix } from "../src/worker/keys";

describe("validKey", () => {
  it.each(["photos/a b#1?.jpg", "ünï/ç.png", "a", "a/b.txt", ".../x..y"])(
    "accepts %s",
    (key) => {
      expect(validKey(key)).toBe(true);
    },
  );

  it.each(["", "/a", "a/../b", "..", "a/..", "a//b", "a/", "/"])(
    "rejects %s",
    (key) => {
      expect(validKey(key)).toBe(false);
    },
  );

  it("allows exactly 1024 UTF-8 bytes and rejects 1025", () => {
    expect(validKey("a".repeat(1024))).toBe(true);
    expect(validKey("a".repeat(1025))).toBe(false);
    expect(validKey("ü".repeat(512))).toBe(true);
    expect(validKey("ü".repeat(513))).toBe(false);
  });
});

describe("validPrefix", () => {
  it.each(["", "photos/", "a/b/", "ünï/"])("accepts %s", (prefix) => {
    expect(validPrefix(prefix)).toBe(true);
  });

  it.each(["photos", "/", "a//", "../", "/a/", "a/../b/"])(
    "rejects %s",
    (prefix) => {
      expect(validPrefix(prefix)).toBe(false);
    },
  );

  it("allows a 1024-byte key part and rejects a longer one", () => {
    expect(validPrefix(`${"a".repeat(1024)}/`)).toBe(true);
    expect(validPrefix(`${"a".repeat(1025)}/`)).toBe(false);
  });
});
