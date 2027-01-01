import React, { useState, useMemo } from "react";

// ---------------------------------------------------------------------------
// 类型
// ---------------------------------------------------------------------------

/** 压缩对话框确认时返回的参数 */
export interface CompressConfirmParams {
  archivePath: string;
  format: string;
}

export interface CompressDialogProps {
  /** 要打包的文件列表（完整路径） */
  files: string[];
  /** 默认输出目录 */
  defaultDir: string;
  /** 确认回调 */
  onConfirm: (params: CompressConfirmParams) => void;
  /** 取消回调 */
  onCancel: () => void;
}

// ---------------------------------------------------------------------------
// 常量
// ---------------------------------------------------------------------------

/** 支持的归档格式（含可新建的 7z/rar） */
const FORMAT_OPTIONS = [
  { value: "zip", label: "ZIP (.zip)", ext: ".zip" },
  { value: "7z", label: "7Z (.7z)", ext: ".7z" },
  { value: "rar", label: "RAR (.rar)", ext: ".rar" },
  { value: "tar.gz", label: "TAR.GZ (.tar.gz)", ext: ".tar.gz" },
  { value: "tar.bz2", label: "TAR.BZ2 (.tar.bz2)", ext: ".tar.bz2" },
  { value: "tar.xz", label: "TAR.XZ (.tar.xz)", ext: ".tar.xz" },
  { value: "tar.zst", label: "TAR.ZST (.tar.zst)", ext: ".tar.zst" },
  { value: "tar.lz4", label: "TAR.LZ4 (.tar.lz4)", ext: ".tar.lz4" },
  { value: "tar", label: "TAR (.tar)", ext: ".tar" },
] as const;

// ---------------------------------------------------------------------------
// 辅助函数
// ---------------------------------------------------------------------------

/** 从文件路径中提取文件名 */
const baseName = (path: string): string =>
  path.split(/[\\/]/).pop() || "archive";

/** 确保路径末尾有斜杠 */
const ensureTrailingSlash = (dir: string): string =>
  dir.endsWith("/") || dir.endsWith("\\") ? dir : `${dir}/`;

// ---------------------------------------------------------------------------
// 组件
// ---------------------------------------------------------------------------

const CompressDialog: React.FC<CompressDialogProps> = ({
  files,
  defaultDir,
  onConfirm,
  onCancel,
}) => {
  const [format, setFormat] = useState<string>("zip");

  /** 根据首个文件名称和格式自动生成默认归档名 */
  const defaultName = useMemo(() => {
    if (files.length === 0) return "archive";
    if (files.length === 1) return baseName(files[0]);
    return "archive";
  }, [files]);

  const [archiveName, setArchiveName] = useState(defaultName);

  /** 当前格式对应的扩展名 */
  const currentExt =
    FORMAT_OPTIONS.find((f) => f.value === format)?.ext ?? ".zip";

  /** 完整输出路径 */
  const fullPath = `${ensureTrailingSlash(defaultDir)}${archiveName}${currentExt}`;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveName.trim()) return;
    onConfirm({ archivePath: fullPath, format });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <form
        onSubmit={handleSubmit}
        className="w-[440px] rounded-lg bg-white shadow-2xl dark:bg-gray-800 p-6"
      >
        {/* 标题 */}
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-4">
          创建归档
        </h2>

        {/* 文件列表摘要 */}
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          将 <span className="font-semibold text-teal-600 dark:text-teal-400">{files.length}</span>{" "}
          个项目打包为归档文件
        </p>

        {/* 归档名称 */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            归档名称
          </label>
          <input
            autoFocus
            type="text"
            value={archiveName}
            onChange={(e) => setArchiveName(e.target.value)}
            className="w-full px-3 py-2 rounded border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            placeholder="输入归档名称"
          />
        </div>

        {/* 格式选择 */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            归档格式
          </label>
          <div className="flex flex-wrap gap-3">
            {FORMAT_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer text-sm transition-colors ${
                  format === opt.value
                    ? "bg-teal-500 text-white"
                    : "bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600"
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  value={opt.value}
                  checked={format === opt.value}
                  onChange={() => setFormat(opt.value)}
                  className="hidden"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </div>

        {/* 输出路径预览 */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            输出路径
          </label>
          <p
            className="text-xs text-gray-500 dark:text-gray-400 font-mono truncate"
            title={fullPath}
          >
            {fullPath}
          </p>
        </div>

        {/* 操作按钮 */}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-1.5 rounded bg-gray-300 hover:bg-gray-400 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-100 text-sm font-medium transition-colors"
          >
            取消
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 rounded bg-teal-500 hover:bg-teal-600 text-white text-sm font-medium transition-colors"
          >
            创建
          </button>
        </div>
      </form>
    </div>
  );
};

export default CompressDialog;
