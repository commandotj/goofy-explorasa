//! `goofy-codec` 适配层：全部格式的列表 / 解压 / 新建。

use std::collections::HashSet;
use std::path::{Path, PathBuf};

use goofy_codec::{CreateOptions, ExtractOptions, Format, ListOptions, MatchMode};

use crate::detect::ArchiveFormat;
use crate::entry::ArchiveEntry;
use crate::error::ArchiveError;
use crate::path_util::{entry_display_name, is_direct_child};

fn map_err(err: goofy_codec::Error) -> ArchiveError {
    use goofy_codec::Error as E;
    match err {
        E::Io(e) => ArchiveError::io(e),
        E::PasswordRequired | E::BadPassword => ArchiveError::PasswordRequired,
        E::PathTraversal(entry) => ArchiveError::ZipSlip { entry },
        E::Corrupt(msg) => ArchiveError::parse(msg),
        other => ArchiveError::other(other.to_string()),
    }
}

/// 列出 `inner_dir` 的直接子项；归档未显式存储的目录按路径补齐。
pub fn list(path: &Path, inner_dir: &str) -> Result<Vec<ArchiveEntry>, ArchiveError> {
    let info = goofy_codec::list(path, &ListOptions::default()).map_err(map_err)?;
    let inner = inner_dir.trim_end_matches('/');
    let prefix = if inner.is_empty() { String::new() } else { format!("{inner}/") };

    let mut out: Vec<ArchiveEntry> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    for e in info.entries {
        let full = e.path.trim_start_matches("./").trim_end_matches('/');
        let Some(rest) = full.strip_prefix(&prefix).filter(|r| !r.is_empty()) else {
            continue;
        };
        let direct = is_direct_child(full, inner);
        let path = match rest.find('/') {
            Some(slash) => format!("{prefix}{}", &rest[..slash]),
            None => full.to_string(),
        };
        if !seen.insert(path.clone()) {
            continue;
        }
        let size = if direct { e.size } else { 0 };
        out.push(ArchiveEntry {
            name: entry_display_name(&path),
            path,
            size,
            compressed_size: if direct { e.compressed_size.unwrap_or(e.size) } else { 0 },
            is_directory: !direct || e.is_dir,
            mtime: e.modified.filter(|_| direct).map(|s| s as f64 * 1000.0),
        });
    }
    out.sort_by(|a, b| b.is_directory.cmp(&a.is_directory).then(a.name.cmp(&b.name)));
    Ok(out)
}

/// 解压。引擎默认：不覆盖已有文件、不经符号链接写出、有解压体积与条目上限。
pub fn extract(path: &Path, dest: &Path, entries: Option<&[String]>) -> Result<(), ArchiveError> {
    let mut opts = ExtractOptions::new(dest);
    if let Some(selected) = entries {
        if selected.is_empty() {
            return Ok(());
        }
        opts.include = selected.to_vec();
        opts.match_mode = MatchMode::Exact;
    }
    let report = goofy_codec::extract(path, &opts, None).map_err(map_err)?;
    let problems: Vec<String> = report.failed.into_iter().chain(report.partial).collect();
    if problems.is_empty() {
        Ok(())
    } else {
        Err(ArchiveError::other(format!("部分条目解压失败: {}", problems.join("; "))))
    }
}

/// 新建归档（RAR 除外）。
pub fn create(sources: &[PathBuf], dest: &Path, format: ArchiveFormat) -> Result<(), ArchiveError> {
    let format = match format {
        ArchiveFormat::Zip => Format::Zip,
        ArchiveFormat::SevenZ => Format::SevenZ,
        ArchiveFormat::Tar => Format::Tar,
        ArchiveFormat::TarGz => Format::TarGz,
        ArchiveFormat::TarBz2 => Format::TarBz2,
        ArchiveFormat::TarXz => Format::TarXz,
        ArchiveFormat::TarZst => Format::TarZst,
        ArchiveFormat::TarLz4 => Format::TarLz4,
        ArchiveFormat::Gz => Format::Gz,
        ArchiveFormat::Bz2 => Format::Bz2,
        ArchiveFormat::Xz => Format::Xz,
        ArchiveFormat::Zst => Format::Zst,
        ArchiveFormat::Lz4 => Format::Lz4,
        _ => return Err(ArchiveError::other("该归档格式不支持创建")),
    };
    goofy_codec::create(dest, sources, &CreateOptions::new(format), None)
        .map(|_| ())
        .map_err(map_err)
}
