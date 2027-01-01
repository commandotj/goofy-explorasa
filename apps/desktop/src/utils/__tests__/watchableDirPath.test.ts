import {
  normalizeWatchPath,
  resolveWatchableDirPath,
} from "../watchableDirPath";

describe("watchableDirPath", () => {
  it("normalizes slashes and trailing slash", () => {
    expect(normalizeWatchPath("/tmp/foo/")).toBe("/tmp/foo");
    expect(normalizeWatchPath("C:\\Users\\me\\")).toBe("C:/Users/me");
  });

  it("returns null for remote and archive-inner paths", () => {
    expect(resolveWatchableDirPath("remote://abc/home")).toBeNull();
    expect(
      resolveWatchableDirPath("/tmp/archive.zip/inner/file.txt"),
    ).toBeNull();
  });

  it("returns normalized local directory path", () => {
    expect(resolveWatchableDirPath("/Users/me/Documents/")).toBe(
      "/Users/me/Documents",
    );
  });
});
