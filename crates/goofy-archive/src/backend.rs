use std::path::{Path, PathBuf};

use crate::detect::{detect_format, ArchiveFormat};
use crate::entry::ArchiveEntry;
use crate::error::ArchiveError;
use crate::rar_backend::create_rar;
use crate::tar_backend::append_to_tar_format;
use crate::zip_backend::append_to_zip;

#[derive(Debug, Clone)]
pub struct ArchiveBackend {
    path: PathBuf,
    format: ArchiveFormat,
}

pub trait ArchiveReader {
    fn list(&self, inner_dir: &str) -> Result<Vec<ArchiveEntry>, ArchiveError>;
    fn extract(&self, dest: &Path, entries: Option<&[String]>) -> Result<(), ArchiveError>;
}

pub trait ArchiveWriter {
    fn create(&self, sources: &[PathBuf], dest: &Path) -> Result<(), ArchiveError>;
}

impl ArchiveReader for ArchiveBackend {
    fn list(&self, inner_dir: &str) -> Result<Vec<ArchiveEntry>, ArchiveError> {
        crate::engine::list(&self.path, inner_dir)
    }

    fn extract(&self, dest: &Path, entries: Option<&[String]>) -> Result<(), ArchiveError> {
        crate::engine::extract(&self.path, dest, entries)
    }
}

impl ArchiveWriter for ArchiveBackend {
    fn create(&self, sources: &[PathBuf], dest: &Path) -> Result<(), ArchiveError> {
        match self.format {
            ArchiveFormat::Rar => create_rar(sources, dest),
            format => crate::engine::create(sources, dest, format),
        }
    }
}

pub fn open_backend(path: &Path) -> Result<ArchiveBackend, ArchiveError> {
    let format = detect_format(path)?;
    Ok(ArchiveBackend { path: path.to_path_buf(), format })
}

pub fn create_backend_for_format(
    format: ArchiveFormat,
    dest: &Path,
) -> Result<ArchiveBackend, ArchiveError> {
    Ok(ArchiveBackend { path: dest.to_path_buf(), format })
}

pub fn append_to_archive(
    format: ArchiveFormat,
    existing: &Path,
    sources: &[PathBuf],
) -> Result<(), ArchiveError> {
    if !format.supports_append() {
        return Err(ArchiveError::other("该归档格式不支持追加"));
    }
    match format {
        ArchiveFormat::Zip => append_to_zip(existing, sources),
        ArchiveFormat::TarGz
        | ArchiveFormat::TarBz2
        | ArchiveFormat::TarXz
        | ArchiveFormat::Tar => append_to_tar_format(existing, sources, format),
        _ => Err(ArchiveError::other("该归档格式不支持追加")),
    }
}

/// 向已有归档追加指定归档内路径名的条目（归档互拷）。
pub fn append_named_to_archive(
    format: ArchiveFormat,
    existing: &Path,
    entries: &[(String, PathBuf)],
) -> Result<(), ArchiveError> {
    if !format.supports_append() {
        return Err(ArchiveError::other("该归档格式不支持追加"));
    }
    match format {
        ArchiveFormat::Zip => crate::zip_backend::append_named_to_zip(existing, entries),
        ArchiveFormat::TarGz
        | ArchiveFormat::TarBz2
        | ArchiveFormat::TarXz
        | ArchiveFormat::Tar => {
            crate::tar_backend::append_named_to_tar_format(existing, entries, format)
        }
        _ => Err(ArchiveError::other("该归档格式不支持追加")),
    }
}

