//! 列表行与能力位。

use serde::{Deserialize, Serialize};

/// 目录列表单行（映射为 UI `FileEntry`）。
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VfsEntry {
    pub name: String,
    pub is_directory: bool,
    pub size: Option<u64>,
    pub mtime: Option<i64>,
    /// 进入子目录时传给 `list_vfs` 的显示路径
    pub child_path: String,
    /// 归档内逻辑路径（extract / plan_operation）；Local 为 None
    pub archive_inner: Option<String>,
}

/// 路径能力位（驱动 UI 灰显，替代散落 `isInArchive`）。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct VfsCaps {
    pub list: bool,
    pub read: bool,
    pub write: bool,
    pub delete: bool,
    pub mkdir: bool,
    pub drag_source: bool,
    pub drag_target: bool,
    pub extract_to_local: bool,
}

impl VfsCaps {
    pub const LOCAL_DIR: Self = Self {
        list: true,
        read: true,
        write: true,
        delete: true,
        mkdir: true,
        drag_source: true,
        drag_target: true,
        extract_to_local: false,
    };

    pub const ARCHIVE_INNER: Self = Self {
        list: true,
        read: true,
        write: false,
        delete: false,
        mkdir: false,
        drag_source: false,
        drag_target: false,
        extract_to_local: true,
    };

    pub const ARCHIVE_FILE_AS_ENTRY: Self = Self {
        list: false,
        read: false,
        write: false,
        delete: true,
        mkdir: false,
        drag_source: true,
        drag_target: false,
        extract_to_local: true,
    };

    pub const REMOTE_DIR: Self = Self {
        list: true,
        read: true,
        write: true,
        delete: true,
        mkdir: true,
        drag_source: true,
        drag_target: true,
        extract_to_local: false,
    };
}
