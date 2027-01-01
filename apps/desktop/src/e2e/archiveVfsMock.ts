import type { FileEntry } from "../api/tauri-bridge";
import type { VfsEntry } from "../api/vfs-bridge";

/** E2E / mock 归档 fixture 路径 */
export const E2E_ARCHIVE_ROOT = "/tmp/demo.tar.bz2";
export const E2E_ARCHIVE_INNER = "/tmp/demo.tar.bz2/docs";
export const E2E_ARCHIVE_7Z = "/tmp/demo.7z";
export const E2E_ARCHIVE_7Z_INNER = "/tmp/demo.7z/docs";
export const E2E_ARCHIVE_RAR = "/tmp/demo.rar";
export const E2E_ARCHIVE_RAR_INNER = "/tmp/demo.rar/docs";
export const E2E_ARCHIVE_BAD = "/tmp/fake.tar.bz2";

const HOME_ENTRIES: VfsEntry[] = [
  {
    name: "readme.txt",
    isDirectory: false,
    size: 128,
    mtime: 1_700_000_000_000,
    childPath: "/mock/home/readme.txt",
    archiveInner: null,
  },
  {
    name: "docs",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: "/mock/home/docs",
    archiveInner: null,
  },
  {
    name: "demo.tar.bz2",
    isDirectory: false,
    size: 4096,
    mtime: 1_700_000_000_000,
    childPath: E2E_ARCHIVE_ROOT,
    archiveInner: null,
  },
  {
    name: "demo.7z",
    isDirectory: false,
    size: 2048,
    mtime: 1_700_000_000_000,
    childPath: E2E_ARCHIVE_7Z,
    archiveInner: null,
  },
  {
    name: "demo.rar",
    isDirectory: false,
    size: 2048,
    mtime: 1_700_000_000_000,
    childPath: E2E_ARCHIVE_RAR,
    archiveInner: null,
  },
  {
    name: "fake.tar.bz2",
    isDirectory: false,
    size: 128,
    mtime: 1_700_000_000_000,
    childPath: E2E_ARCHIVE_BAD,
    archiveInner: null,
  },
  {
    name: "Downloads",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: "/mock/home/Downloads",
    archiveInner: null,
  },
  {
    name: "Pictures",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: "/mock/home/Pictures",
    archiveInner: null,
  },
  {
    name: "budget-2026.xlsx",
    isDirectory: false,
    size: 18_432,
    mtime: 1_730_000_000_000,
    childPath: "/mock/home/budget-2026.xlsx",
    archiveInner: null,
  },
  {
    name: "goofy-mark.svg",
    isDirectory: false,
    size: 4_096,
    mtime: 1_735_000_000_000,
    childPath: "/mock/home/goofy-mark.svg",
    archiveInner: null,
  },
  {
    name: ".zshrc",
    isDirectory: false,
    size: 1_024,
    mtime: 1_740_000_000_000,
    childPath: "/mock/home/.zshrc",
    archiveInner: null,
  },
  {
    name: "workspace",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: "/mock/home/workspace",
    archiveInner: null,
  },
  {
    name: "tax-2025.pdf",
    isDirectory: false,
    size: 324_096,
    mtime: 1_746_000_000_000,
    childPath: "/mock/home/tax-2025.pdf",
    archiveInner: null,
  },
  {
    name: "meeting-notes.md",
    isDirectory: false,
    size: 6_144,
    mtime: 1_748_000_000_000,
    childPath: "/mock/home/meeting-notes.md",
    archiveInner: null,
  },
  {
    name: "family-photo.jpg",
    isDirectory: false,
    size: 2_359_296,
    mtime: 1_750_000_000_000,
    childPath: "/mock/home/family-photo.jpg",
    archiveInner: null,
  },
  {
    name: "music.flac",
    isDirectory: false,
    size: 32_768_000,
    mtime: 1_752_000_000_000,
    childPath: "/mock/home/music.flac",
    archiveInner: null,
  },
  {
    name: "backup.sqlite",
    isDirectory: false,
    size: 8_388_608,
    mtime: 1_754_000_000_000,
    childPath: "/mock/home/backup.sqlite",
    archiveInner: null,
  },
  {
    name: "Goofy.app",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: "/mock/home/Goofy.app",
    archiveInner: null,
  },
  {
    name: "Videos",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: "/mock/home/Videos",
    archiveInner: null,
  },
  {
    name: "work.tar.gz",
    isDirectory: false,
    size: 7_340_032,
    mtime: 1_756_000_000_000,
    childPath: "/mock/home/work.tar.gz",
    archiveInner: null,
  },
];

const TMP_ENTRIES: VfsEntry[] = [
  {
    name: "fake.tar.bz2",
    isDirectory: false,
    size: 128,
    mtime: null,
    childPath: E2E_ARCHIVE_BAD,
    archiveInner: null,
  },
];

const ARCHIVE_ROOT_ENTRIES: VfsEntry[] = [
  {
    name: "docs",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: E2E_ARCHIVE_INNER,
    archiveInner: "docs",
  },
];

const ARCHIVE_INNER_ENTRIES: VfsEntry[] = [
  {
    name: "readme.txt",
    isDirectory: false,
    size: 42,
    mtime: 1_700_000_000_000,
    childPath: `${E2E_ARCHIVE_INNER}/readme.txt`,
    archiveInner: "docs/readme.txt",
  },
  {
    name: "notes.txt",
    isDirectory: false,
    size: 24,
    mtime: 1_700_000_000_000,
    childPath: `${E2E_ARCHIVE_INNER}/notes.txt`,
    archiveInner: "docs/notes.txt",
  },
];

const ARCHIVE_7Z_ROOT_ENTRIES: VfsEntry[] = [
  {
    name: "docs",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: E2E_ARCHIVE_7Z_INNER,
    archiveInner: "docs",
  },
];

const ARCHIVE_7Z_INNER_ENTRIES: VfsEntry[] = [
  {
    name: "readme.txt",
    isDirectory: false,
    size: 42,
    mtime: 1_700_000_000_000,
    childPath: `${E2E_ARCHIVE_7Z_INNER}/readme.txt`,
    archiveInner: "docs/readme.txt",
  },
];

const ARCHIVE_RAR_ROOT_ENTRIES: VfsEntry[] = [
  {
    name: "docs",
    isDirectory: true,
    size: null,
    mtime: null,
    childPath: E2E_ARCHIVE_RAR_INNER,
    archiveInner: "docs",
  },
];

const ARCHIVE_RAR_INNER_ENTRIES: VfsEntry[] = [
  {
    name: "readme.txt",
    isDirectory: false,
    size: 42,
    mtime: 1_700_000_000_000,
    childPath: `${E2E_ARCHIVE_RAR_INNER}/readme.txt`,
    archiveInner: "docs/readme.txt",
  },
];

export function mockListVfs(path: string): VfsEntry[] {
  if (path === E2E_ARCHIVE_BAD) {
    throw new Error("归档扩展名与文件内容不匹配");
  }
  if (path === E2E_ARCHIVE_ROOT) return ARCHIVE_ROOT_ENTRIES;
  if (path === E2E_ARCHIVE_INNER) return ARCHIVE_INNER_ENTRIES;
  if (path === E2E_ARCHIVE_7Z) return ARCHIVE_7Z_ROOT_ENTRIES;
  if (path === E2E_ARCHIVE_7Z_INNER) return ARCHIVE_7Z_INNER_ENTRIES;
  if (path === E2E_ARCHIVE_RAR) return ARCHIVE_RAR_ROOT_ENTRIES;
  if (path === E2E_ARCHIVE_RAR_INNER) return ARCHIVE_RAR_INNER_ENTRIES;
  if (path === "/tmp") return TMP_ENTRIES;
  if (path === "/mock/home" || path === "") return HOME_ENTRIES;
  return HOME_ENTRIES;
}

export const E2E_MOCK_ENTRIES: FileEntry[] = HOME_ENTRIES.map((e) => ({
  name: e.name,
  isDirectory: e.isDirectory,
  size: e.size ?? undefined,
  mtime: e.mtime ?? undefined,
  childPath: e.childPath,
  archiveInner: e.archiveInner ?? undefined,
}));
