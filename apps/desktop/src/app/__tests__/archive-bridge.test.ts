import {
  ARCHIVE_EXTENSIONS,
  isArchiveFile,
  parseVirtualPath,
} from "../../api/archive-bridge";

describe("ARCHIVE_EXTENSIONS", () => {
  /** Rust `SUPPORTED_ARCHIVE_EXTENSIONS` 的 P0 导航子集（含 .7z/.rar；压缩对话框另含 zip/7z/rar 创建） */
  const RUST_P0_SUBSET = [
  ".zip.001",
  ".tar.bz2",
  ".tar.zst",
  ".tar.lz4",
  ".7z.001",
  ".tar.gz",
  ".tar.xz",
  ".tbz2",
  ".tzst",
  ".udeb",
  ".cpio",
  ".mpkg",
  ".zip",
  ".jar",
  ".war",
  ".rar",
  ".tgz",
  ".txz",
  ".tar",
  ".bz2",
  ".zst",
  ".lz4",
  ".iso",
  ".cab",
  ".deb",
  ".ipk",
  ".rpm",
  ".xar",
  ".xip",
  ".pkg",
  ".7z",
  ".gz",
  ".xz",
  ".ar",
  ".a",
] as const;

  it("matches Rust P0 subset (longest suffix first)", () => {
    expect([...ARCHIVE_EXTENSIONS]).toEqual([...RUST_P0_SUBSET]);
  });

  it("lists longer tar suffixes before .tar", () => {
    const tarIndex = ARCHIVE_EXTENSIONS.indexOf(".tar");
    expect(ARCHIVE_EXTENSIONS.indexOf(".tar.bz2")).toBeLessThan(tarIndex);
    expect(ARCHIVE_EXTENSIONS.indexOf(".tar.xz")).toBeLessThan(tarIndex);
    expect(ARCHIVE_EXTENSIONS.indexOf(".tar.gz")).toBeLessThan(tarIndex);
  });
});

describe("isArchiveFile", () => {
  it.each([
    "backup.zip",
    "data.tar.gz",
    "archive.tgz",
    "plain.tar",
    "pkg.tar.bz2",
    "pkg.tar.xz",
  ])("returns true for %s", (name) => {
    expect(isArchiveFile(name)).toBe(true);
  });

  it("returns false for non-archives", () => {
    expect(isArchiveFile("readme.txt")).toBe(false);
    expect(isArchiveFile("evil.zip.exe")).toBe(false);
  });
});

describe("parseVirtualPath", () => {
  it("parses zip inner path", () => {
    expect(
      parseVirtualPath("/home/u/docs/archive.zip/folder/file.txt")
    ).toEqual({
      isArchive: true,
      archivePath: "/home/u/docs/archive.zip",
      innerDir: "folder/file.txt",
    });
  });

  it("parses tar.bz2 inner path", () => {
    expect(parseVirtualPath("/tmp/pkg.tar.bz2/inner")).toEqual({
      isArchive: true,
      archivePath: "/tmp/pkg.tar.bz2",
      innerDir: "inner",
    });
  });

  it("parses tar.xz inner path", () => {
    expect(parseVirtualPath("/data/a.tar.xz/sub/dir")).toEqual({
      isArchive: true,
      archivePath: "/data/a.tar.xz",
      innerDir: "sub/dir",
    });
  });

  it("returns non-archive for plain paths", () => {
    expect(parseVirtualPath("/home/u/file.txt")).toEqual({
      isArchive: false,
      archivePath: "",
      innerDir: "",
    });
  });
});
