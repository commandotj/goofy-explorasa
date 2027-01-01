//! 归档域错误类型（G1/G2 安全拒绝含在内）。

use std::fmt;
use std::path::PathBuf;

use crate::detect::ArchiveFormat;

/// 归档操作失败原因。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ArchiveError {
    /// 底层 I/O。
    Io(String),
    /// 扩展名与 magic 不一致（RFC §格式检测）。
    FormatMismatch {
        path: PathBuf,
        expected: ArchiveFormat,
    },
    /// 不支持的扩展名。
    UnsupportedExtension(String),
    /// Zip slip / 路径逃出目标目录（G1）。
    ZipSlip { entry: String },
    /// 绝对路径条目（G1）。
    AbsolutePathRejected { entry: String },
    /// 符号链接或硬链接条目（G2）。
    SymlinkRejected { entry: String },
    /// 解析归档结构失败。
    Parse(String),
    /// 需要密码（P2 对话框；S3 只读检测）。
    PasswordRequired,
    /// 其他业务错误。
    Other(String),
}

impl ArchiveError {
    pub fn io<E: fmt::Display>(err: E) -> Self {
        Self::Io(err.to_string())
    }

    pub fn parse(msg: impl Into<String>) -> Self {
        Self::Parse(msg.into())
    }

    pub fn other(msg: impl Into<String>) -> Self {
        Self::Other(msg.into())
    }
}

impl fmt::Display for ArchiveError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Io(msg) => write!(f, "I/O 错误: {}", msg),
            Self::FormatMismatch { path, expected } => {
                write!(
                    f,
                    "归档扩展名与文件内容不匹配: {} (期望 {:?})",
                    path.display(),
                    expected
                )
            }
            Self::UnsupportedExtension(ext) => write!(f, "不支持的归档格式: {}", ext),
            Self::ZipSlip { entry } => write!(f, "拒绝不安全路径 (zip slip): {}", entry),
            Self::AbsolutePathRejected { entry } => {
                write!(f, "拒绝绝对路径条目: {}", entry)
            }
            Self::SymlinkRejected { entry } => write!(f, "拒绝符号链接条目: {}", entry),
            Self::Parse(msg) => write!(f, "解析归档失败: {}", msg),
            Self::PasswordRequired => write!(f, "归档需要密码"),
            Self::Other(msg) => write!(f, "{}", msg),
        }
    }
}

impl std::error::Error for ArchiveError {}
