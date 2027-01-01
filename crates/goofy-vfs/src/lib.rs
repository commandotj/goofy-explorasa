//! Goofy 虚拟文件系统：路径 SSOT、列表、能力、操作路由（RFC-019 V1）。

mod caps;
mod entry;
mod error;
mod list;
mod path;
mod router;

pub use caps::capabilities;
pub use entry::{VfsCaps, VfsEntry};
pub use error::VfsError;
pub use goofy_archive::SUPPORTED_ARCHIVE_EXTENSIONS;
pub use list::list;
pub use path::{
    archive_display_path, parent_display_path, parse_path, P0_ARCHIVE_EXTENSIONS, REMOTE_PREFIX,
    VfsPath,
};
pub use router::{plan_operation, OperationPlan, VfsOperation};
