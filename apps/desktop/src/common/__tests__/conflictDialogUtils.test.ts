import {
  buildConflictSummary,
  CONFLICT_COPY_DEST_NEWER,
  CONFLICT_COPY_DIFF_SIZE,
  CONFLICT_COPY_PARTIAL_MTIME,
  CONFLICT_COPY_SAME_MTIME,
  CONFLICT_COPY_SAME_SIZE,
  CONFLICT_COPY_SOURCE_NEWER,
  middleEllipsis,
  splitPathParentBase,
} from "@goofy/ui/src/conflictDialogUtils";

describe("conflictDialogUtils", () => {
  it("splitPathParentBase 拆分父路径与文件名", () => {
    expect(splitPathParentBase("/a/b/c.png")).toEqual({
      parent: "/a/b",
      base: "c.png",
    });
    expect(splitPathParentBase("C:\\foo\\bar.txt")).toEqual({
      parent: "C:/foo",
      base: "bar.txt",
    });
  });

  it("middleEllipsis 超长中间省略", () => {
    const s = "abcdefghijklmnopqrstuvwxyz";
    expect(middleEllipsis(s, 12)).toMatch(/^.{5}….{5}$/);
    expect(middleEllipsis("short", 20)).toBe("short");
  });

  it("buildConflictSummary 时间与大小组合", () => {
    const labels = (a: number, b: number, sz1: number, sz2: number) =>
      buildConflictSummary(a, b, sz1, sz2).map((x: { label: string }) => x.label);

    expect(labels(10, 5, 1, 2)).toEqual([
      CONFLICT_COPY_SOURCE_NEWER,
      CONFLICT_COPY_DIFF_SIZE,
    ]);
    expect(labels(3, 9, 100, 100)).toEqual([
      CONFLICT_COPY_DEST_NEWER,
      CONFLICT_COPY_SAME_SIZE,
    ]);
    expect(labels(7, 7, 1, 1)).toEqual([
      CONFLICT_COPY_SAME_MTIME,
      CONFLICT_COPY_SAME_SIZE,
    ]);
    expect(labels(0, 9, 1, 1)).toEqual([
      CONFLICT_COPY_PARTIAL_MTIME,
      CONFLICT_COPY_SAME_SIZE,
    ]);
    expect(labels(0, 0, 3, 3)).toEqual([CONFLICT_COPY_SAME_SIZE]);
  });
});
