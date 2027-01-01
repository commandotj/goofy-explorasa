//! VFS 层错误。

use std::fmt;

use goofy_archive::ArchiveError;

/// 虚拟文件系统操作错误。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum VfsError {
    Archive(ArchiveError),
    Parse(String),
    Unsupported(String),
    Io(String),
}

impl VfsError {
    pub fn parse(msg: impl Into<String>) -> Self {
        Self::Parse(msg.into())
    }

    pub fn unsupported(msg: impl Into<String>) -> Self {
        Self::Unsupported(msg.into())
    }

    pub fn io(err: impl fmt::Display) -> Self {
        Self::Io(err.to_string())
    }
}

impl From<ArchiveError> for VfsError {
    fn from(value: ArchiveError) -> Self {
        Self::Archive(value)
    }
}

impl fmt::Display for VfsError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Archive(e) => write!(f, "{}", e),
            Self::Parse(msg) => write!(f, "路径解析失败: {}", msg),
            Self::Unsupported(msg) => write!(f, "不支持: {}", msg),
            Self::Io(msg) => write!(f, "I/O 错误: {}", msg),
        }
    }
}

impl std::error::Error for VfsError {}
