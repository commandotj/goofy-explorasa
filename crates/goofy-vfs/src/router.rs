//! Operation Router — `plan_operation` SSOT（G11 / G14）。

use std::path::{Path, PathBuf};

use goofy_archive::{detect_format_by_name, ArchiveFormat};
use goofy_core_ops::FileOpType;

use crate::path::{parse_path, VfsPath};

/// UI / command 触发的 VFS 操作种类。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum VfsOperation {
    Copy,
    Move,
    /// 打包为新归档（目标路径为归档文件路径）
    Compress,
}

/// 路由结果（V2 command dispatch 依据）。
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum OperationPlan {
    FileOps {
        op: FileOpType,
        sources: Vec<PathBuf>,
        dest: PathBuf,
    },
    ExtractArchive {
        archive: PathBuf,
        inner_entries: Vec<String>,
        dest: PathBuf,
    },
    Compress {
        sources: Vec<PathBuf>,
        dest_archive: PathBuf,
        format: ArchiveFormat,
    },
    AppendArchive {
        sources: Vec<PathBuf>,
        dest_archive: PathBuf,
        format: ArchiveFormat,
    },
    ArchiveInterCopy {
        sources: Vec<PathBuf>,
        dest_archive: PathBuf,
    },
    Unsupported {
        reason: String,
    },
}

/// 唯一编排入口（G11）。
pub fn plan_operation(
    sources: &[PathBuf],
    dest_display: &Path,
    op: VfsOperation,
) -> OperationPlan {
    if sources.is_empty() {
        return OperationPlan::Unsupported {
            reason: "未选择源路径".to_string(),
        };
    }

    let dest_vfs = match parse_path(&dest_display.to_string_lossy()) {
        Ok(v) => v,
        Err(e) => {
            return OperationPlan::Unsupported {
                reason: e.to_string(),
            }
        }
    };

  let source_vfs: Vec<VfsPath> = sources
        .iter()
        .filter_map(|s| parse_path(&s.to_string_lossy()).ok())
        .collect();

    if source_vfs.len() != sources.len() {
        return OperationPlan::Unsupported {
            reason: "源路径解析失败".to_string(),
        };
    }

    // G14 #9：目标为归档 inner → 一律 Unsupported
    if let VfsPath::Archive { inner, .. } = &dest_vfs {
        if !inner.is_empty() {
            return OperationPlan::Unsupported {
                reason: "不能复制到归档内部路径（P0）".to_string(),
            };
        }
    }

    // G14 #10：Remote 源不走 router（P0）
    if source_vfs.iter().any(|s| s.is_remote()) {
        return OperationPlan::Unsupported {
            reason: "远程源操作不经 plan_operation（P0）".to_string(),
        };
    }

    if dest_vfs.is_remote() {
        return OperationPlan::Unsupported {
            reason: "远程目标操作不经 plan_operation（P0）".to_string(),
        };
    }

    let all_local = source_vfs.iter().all(|s| matches!(s, VfsPath::Local(_)));
    let all_archive = source_vfs.iter().all(|s| s.is_archive());

    match (all_local, all_archive, &dest_vfs, op) {
        (true, false, VfsPath::Local(dest), VfsOperation::Copy) => OperationPlan::FileOps {
            op: FileOpType::Copy,
            sources: sources.to_vec(),
            dest: dest.clone(),
        },
        (true, false, VfsPath::Local(dest), VfsOperation::Move) => OperationPlan::FileOps {
            op: FileOpType::Move,
            sources: sources.to_vec(),
            dest: dest.clone(),
        },
        (false, true, VfsPath::Local(dest), VfsOperation::Copy | VfsOperation::Move) => {
            match collect_archive_extract(sources) {
                Ok((archive, inners)) => OperationPlan::ExtractArchive {
                    archive,
                    inner_entries: inners,
                    dest: dest.clone(),
                },
                Err(reason) => OperationPlan::Unsupported { reason },
            }
        }
        (true, false, VfsPath::Archive { archive_file, inner }, VfsOperation::Compress) => {
            if !inner.is_empty() {
                return OperationPlan::Unsupported {
                    reason: "压缩目标不能是归档内部路径".to_string(),
                };
            }
            match detect_format_by_name(archive_file) {
                Ok(format) if format.supports_compress_create() => OperationPlan::Compress {
                    sources: sources.to_vec(),
                    dest_archive: archive_file.clone(),
                    format,
                },
                Ok(_) => OperationPlan::Unsupported {
                    reason: "不支持的压缩目标格式".to_string(),
                },
                Err(e) => OperationPlan::Unsupported {
                    reason: e.to_string(),
                },
            }
        }
        (true, false, VfsPath::Archive { archive_file, inner }, VfsOperation::Copy | VfsOperation::Move) => {
            if !inner.is_empty() {
                return OperationPlan::Unsupported {
                    reason: "不能复制到归档内部路径".to_string(),
                };
            }
            match detect_format_by_name(archive_file) {
                Ok(format) if format.supports_append() && archive_file.exists() => {
                    OperationPlan::AppendArchive {
                        sources: sources.to_vec(),
                        dest_archive: archive_file.clone(),
                        format,
                    }
                }
                Ok(format) if !format.supports_append() => OperationPlan::Unsupported {
                    reason: "不能向只读归档追加内容（7z/rar）".to_string(),
                },
                Ok(_) => OperationPlan::Unsupported {
                    reason: "目标归档不存在".to_string(),
                },
                Err(e) => OperationPlan::Unsupported {
                    reason: e.to_string(),
                },
            }
        }
        (false, true, VfsPath::Archive { archive_file, .. }, VfsOperation::Copy | VfsOperation::Move) => {
            OperationPlan::ArchiveInterCopy {
                sources: sources.to_vec(),
                dest_archive: archive_file.clone(),
            }
        },
        _ => OperationPlan::Unsupported {
            reason: "混合或不支持的源/目标组合".to_string(),
        },
    }
}

fn collect_archive_extract(sources: &[PathBuf]) -> Result<(PathBuf, Vec<String>), String> {
    let mut archive: Option<PathBuf> = None;
    let mut inners = Vec::new();

    for src in sources {
        let vfs = parse_path(&src.to_string_lossy()).map_err(|e| e.to_string())?;
        let VfsPath::Archive {
            archive_file,
            inner,
        } = vfs
        else {
            return Err("源须均为归档内路径".to_string());
        };

        match &archive {
            Some(existing) if existing != &archive_file => {
                return Err("批量提取须来自同一归档".to_string());
            }
            None => archive = Some(archive_file),
            _ => {}
        }

        if inner.is_empty() {
            return Err("不能提取归档根实体；请选择内部条目".to_string());
        }
        inners.push(inner);
    }

    Ok((archive.unwrap(), inners))
}

#[cfg(test)]
mod tests {
    use super::*;

    struct RouterCase {
        name: &'static str,
        sources: &'static [&'static str],
        dest: &'static str,
        op: VfsOperation,
        expect: fn(&OperationPlan) -> bool,
    }

    fn is_file_ops_copy(plan: &OperationPlan) -> bool {
        matches!(
            plan,
            OperationPlan::FileOps {
                op: FileOpType::Copy,
                ..
            }
        )
    }

    fn is_file_ops_move(plan: &OperationPlan) -> bool {
        matches!(
            plan,
            OperationPlan::FileOps {
                op: FileOpType::Move,
                ..
            }
        )
    }

    fn is_extract(plan: &OperationPlan) -> bool {
        matches!(plan, OperationPlan::ExtractArchive { .. })
    }

    fn is_compress(plan: &OperationPlan) -> bool {
        matches!(plan, OperationPlan::Compress { .. })
    }


    fn is_append(plan: &OperationPlan) -> bool {
        matches!(plan, OperationPlan::AppendArchive { .. })
    }

    fn is_archive_inter_copy(plan: &OperationPlan) -> bool {
        matches!(plan, OperationPlan::ArchiveInterCopy { .. })
    }

    fn is_unsupported(plan: &OperationPlan) -> bool {
        matches!(plan, OperationPlan::Unsupported { .. })
    }

    /// G14 表驱动路由用例
    #[test]
    fn g14_table_driven_router() {
        let cases = [
            RouterCase {
                name: "1 Local→Local Copy",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/out",
                op: VfsOperation::Copy,
                expect: is_file_ops_copy,
            },
            RouterCase {
                name: "2 Local→Local Move",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/out",
                op: VfsOperation::Move,
                expect: is_file_ops_move,
            },
            RouterCase {
                name: "3 Archive→Local Copy (F5)",
                sources: &["/tmp/pkg.zip/readme.txt"],
                dest: "/tmp/out",
                op: VfsOperation::Copy,
                expect: is_extract,
            },
            RouterCase {
                name: "4 Archive→Local Move (F6/G12)",
                sources: &["/tmp/pkg.zip/readme.txt"],
                dest: "/tmp/out",
                op: VfsOperation::Move,
                expect: is_extract,
            },
            RouterCase {
                name: "5 Local→Archive(新建) Compress",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/new.tar.xz",
                op: VfsOperation::Compress,
                expect: is_compress,
            },
            RouterCase {
                name: "6 Local→Archive(已有) Copy (no file)",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/existing.zip",
                op: VfsOperation::Copy,
                expect: is_unsupported,
            },
            RouterCase {
                name: "6b Local→7z Compress",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/new.7z",
                op: VfsOperation::Compress,
                expect: is_compress,
            },
            RouterCase {
                name: "6c Local→rar Compress",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/new.rar",
                op: VfsOperation::Compress,
                expect: is_compress,
            },
            RouterCase {
                name: "7 Archive→Archive Copy",
                sources: &["/tmp/a.zip/x.txt"],
                dest: "/tmp/b.zip",
                op: VfsOperation::Copy,
                expect: is_archive_inter_copy,
            },
            RouterCase {
                name: "8 Archive→Archive inner Copy",
                sources: &["/tmp/a.zip/x.txt"],
                dest: "/tmp/b.zip/inner",
                op: VfsOperation::Copy,
                expect: is_unsupported,
            },
            RouterCase {
                name: "9 *→Archive inner",
                sources: &["/tmp/a.txt"],
                dest: "/tmp/z.zip/inner",
                op: VfsOperation::Copy,
                expect: is_unsupported,
            },
            RouterCase {
                name: "10 Remote→Local Copy",
                sources: &["remote://sess/home/a.txt"],
                dest: "/tmp/out",
                op: VfsOperation::Copy,
                expect: is_unsupported,
            },
        ];

        for case in cases {
            let sources: Vec<PathBuf> = case.sources.iter().map(PathBuf::from).collect();
            let plan = plan_operation(&sources, Path::new(case.dest), case.op);
            assert!(
                (case.expect)(&plan),
                "case {} failed: {:?}",
                case.name,
                plan
            );
        }
    }

    #[test]
    fn g14_append_to_existing_archive() {
        let tmp = tempfile::TempDir::new().unwrap();
        let archive = tmp.path().join("existing.zip");
        std::fs::write(&archive, b"placeholder").unwrap();
        let src = tmp.path().join("a.txt");
        std::fs::write(&src, b"x").unwrap();
        let plan = plan_operation(
            std::slice::from_ref(&src),
            &archive,
            VfsOperation::Copy,
        );
        assert!(is_append(&plan), "plan: {:?}", plan);
    }

    #[test]
    fn g14_append_blocked_for_7z() {
        let tmp = tempfile::TempDir::new().unwrap();
        let archive = tmp.path().join("existing.7z");
        std::fs::write(&archive, b"7z").unwrap();
        let src = tmp.path().join("a.txt");
        std::fs::write(&src, b"x").unwrap();
        let plan = plan_operation(
            std::slice::from_ref(&src),
            &archive,
            VfsOperation::Copy,
        );
        assert!(is_unsupported(&plan), "plan: {:?}", plan);
    }

    #[test]
    fn extract_collects_inner_paths() {
        let sources = vec![
            PathBuf::from("/data/a.zip/docs/a.txt"),
            PathBuf::from("/data/a.zip/docs/b.txt"),
        ];
        let plan = plan_operation(&sources, Path::new("/tmp/out"), VfsOperation::Copy);
        match plan {
            OperationPlan::ExtractArchive {
                archive,
                inner_entries,
                dest,
            } => {
                assert_eq!(archive, PathBuf::from("/data/a.zip"));
                assert_eq!(inner_entries, vec!["docs/a.txt", "docs/b.txt"]);
                assert_eq!(dest, PathBuf::from("/tmp/out"));
            }
            other => panic!("unexpected plan: {:?}", other),
        }
    }
}
