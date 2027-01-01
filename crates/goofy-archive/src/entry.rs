//! 归档内条目 — 全项目唯一 serde 类型（RFC V0）。

use serde::{Deserialize, Serialize};

/// 归档内单条条目，与前端 `ArchiveEntry` 对应。
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveEntry {
    /// 显示名（最后一级）
    pub name: String,
    /// 归档内完整相对路径
    pub path: String,
    /// 解压后大小
    pub size: u64,
    /// 压缩后大小（TAR 系列等于 size）
    pub compressed_size: u64,
    /// 是否为目录
    pub is_directory: bool,
    /// 修改时间（毫秒 Unix），部分格式可能缺失
    pub mtime: Option<f64>,
}
