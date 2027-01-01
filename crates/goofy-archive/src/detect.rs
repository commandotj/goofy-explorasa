//! 扩展名 + magic 格式检测（G3）。

use std::fs::File;
use std::io::Read;
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::error::ArchiveError;
use crate::extensions::extension_from_name;

/// P0 支持的归档格式。
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ArchiveFormat {
    Zip,
    TarGz,
    TarBz2,
    TarXz,
    Tar,
    /// 7z 只读（S3）。
    SevenZ,
    /// RAR 只读（S4）。
    Rar,
    TarZst,
    TarLz4,
    Gz,
    Bz2,
    Xz,
    Zst,
    Lz4,
    Iso,
    Cab,
    Ar,
    Deb,
    Cpio,
    Rpm,
    Xar,
    Pkg,
}

impl ArchiveFormat {
    /// 从压缩对话框格式字符串解析（`zip` / `7z` / `rar` / `tar.gz` …）。
    pub fn from_compress_label(label: &str) -> Result<Self, ArchiveError> {
        match label.to_lowercase().as_str() {
            "zip" => Ok(Self::Zip),
            "7z" => Ok(Self::SevenZ),
            "rar" => Ok(Self::Rar),
            "tar.gz" | "tgz" => Ok(Self::TarGz),
            "tar.bz2" => Ok(Self::TarBz2),
            "tar.xz" => Ok(Self::TarXz),
            "tar" => Ok(Self::Tar),
            "tar.zst" => Ok(Self::TarZst),
            "tar.lz4" => Ok(Self::TarLz4),
            "gz" => Ok(Self::Gz),
            "bz2" => Ok(Self::Bz2),
            "xz" => Ok(Self::Xz),
            "zst" => Ok(Self::Zst),
            "lz4" => Ok(Self::Lz4),
            other => Err(ArchiveError::UnsupportedExtension(other.to_string())),
        }
    }

    /// 压缩对话框是否可**新建**该格式归档（含 7z/rar）。
    pub fn supports_compress_create(self) -> bool {
        !matches!(
            self,
            Self::Iso | Self::Cab | Self::Ar | Self::Deb | Self::Cpio | Self::Rpm | Self::Xar | Self::Pkg
        )
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Zip => "zip",
            Self::SevenZ => "7z",
            Self::Rar => "rar",
            Self::Tar => "tar",
            Self::TarGz => "tar.gz",
            Self::TarBz2 => "tar.bz2",
            Self::TarXz => "tar.xz",
            Self::TarZst => "tar.zst",
            Self::TarLz4 => "tar.lz4",
            Self::Gz => "gz",
            Self::Bz2 => "bz2",
            Self::Xz => "xz",
            Self::Zst => "zst",
            Self::Lz4 => "lz4",
            Self::Iso => "iso",
            Self::Cab => "cab",
            Self::Ar => "ar",
            Self::Deb => "deb",
            Self::Cpio => "cpio",
            Self::Rpm => "rpm",
            Self::Xar => "xar",
            Self::Pkg => "pkg",
        }
    }

    pub fn supports_append(self) -> bool {
        matches!(
            self,
            Self::Zip | Self::TarGz | Self::TarBz2 | Self::TarXz | Self::Tar
        )
    }

    /// 兼容旧调用：等同 [`supports_compress_create`].
    pub fn is_writable(self) -> bool {
        self.supports_compress_create()
    }

    /// 不可追加的归档格式（7z/rar）；仍可通过对话框新建。
    pub fn is_read_only(self) -> bool {
        !self.supports_append()
    }
}

/// 仅按文件名扩展名推断格式（不读 magic）。
pub fn detect_format_by_name(path: &Path) -> Result<ArchiveFormat, ArchiveError> {
    let name = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy();

    match extension_from_name(&name) {
        Some(".zip") | Some(".jar") | Some(".war") | Some(".zip.001") => Ok(ArchiveFormat::Zip),
        Some(".7z") | Some(".7z.001") => Ok(ArchiveFormat::SevenZ),
        Some(".rar") => Ok(ArchiveFormat::Rar),
        Some(".tar.gz") | Some(".tgz") => Ok(ArchiveFormat::TarGz),
        Some(".tar.bz2") | Some(".tbz2") => Ok(ArchiveFormat::TarBz2),
        Some(".tar.xz") | Some(".txz") => Ok(ArchiveFormat::TarXz),
        Some(".tar.zst") | Some(".tzst") => Ok(ArchiveFormat::TarZst),
        Some(".tar.lz4") => Ok(ArchiveFormat::TarLz4),
        Some(".tar") => Ok(ArchiveFormat::Tar),
        Some(".gz") => Ok(ArchiveFormat::Gz),
        Some(".bz2") => Ok(ArchiveFormat::Bz2),
        Some(".xz") => Ok(ArchiveFormat::Xz),
        Some(".zst") => Ok(ArchiveFormat::Zst),
        Some(".lz4") => Ok(ArchiveFormat::Lz4),
        Some(".iso") => Ok(ArchiveFormat::Iso),
        Some(".cab") => Ok(ArchiveFormat::Cab),
        Some(".ar") | Some(".a") => Ok(ArchiveFormat::Ar),
        Some(".deb") | Some(".udeb") | Some(".ipk") => Ok(ArchiveFormat::Deb),
        Some(".cpio") => Ok(ArchiveFormat::Cpio),
        Some(".rpm") => Ok(ArchiveFormat::Rpm),
        Some(".xar") | Some(".xip") => Ok(ArchiveFormat::Xar),
        Some(".pkg") | Some(".mpkg") => Ok(ArchiveFormat::Pkg),
        Some(ext) => Err(ArchiveError::UnsupportedExtension(ext.to_string())),
        None => Err(ArchiveError::UnsupportedExtension(name.to_string())),
    }
}

/// 读取文件头 magic 并与期望格式比对。
pub fn verify_archive_magic(path: &Path, format: ArchiveFormat) -> Result<(), ArchiveError> {
    // plain TAR 无可靠 magic，仅扩展名
    if format == ArchiveFormat::Tar {
        return Ok(());
    }

    let mut file = File::open(path).map_err(ArchiveError::io)?;
    let mut buf = [0u8; 8];
    let n = file.read(&mut buf).map_err(ArchiveError::io)?;

    let ok = match format {
        ArchiveFormat::Zip => n >= 2 && buf[0] == b'P' && buf[1] == b'K',
        ArchiveFormat::TarGz => n >= 2 && buf[0] == 0x1f && buf[1] == 0x8b,
        ArchiveFormat::TarBz2 => n >= 3 && &buf[..3] == b"BZh",
        ArchiveFormat::TarXz => n >= 6 && &buf[..6] == b"\xfd7zXZ\x00",
        ArchiveFormat::Tar => true,
        ArchiveFormat::SevenZ => n >= 6 && &buf[..6] == b"7z\xbc\xaf\x27\x1c",
        ArchiveFormat::Rar => {
            (n >= 8 && &buf[..8] == b"Rar!\x1a\x07\x01\x00")
                || (n >= 7 && &buf[..7] == b"Rar!\x1a\x07\x00")
                || (n >= 4 && &buf[..4] == b"RE~^")
                // 自解压 / 分卷等由引擎识别
                || goofy_codec::detect(path) == Some(goofy_codec::Format::Rar)
        }
        // 其余格式由引擎在读取时校验
        _ => true
    };

    if ok {
        Ok(())
    } else {
        Err(ArchiveError::FormatMismatch {
            path: path.to_path_buf(),
            expected: format,
        })
    }
}

/// 扩展名 +（若文件存在）magic 检测。
pub fn detect_format(path: &Path) -> Result<ArchiveFormat, ArchiveError> {
    let format = detect_format_by_name(path)?;
    if path.is_file() {
        verify_archive_magic(path, format)?;
    }
    Ok(format)
}

/// 打开归档前完整检测；不存在时仅按扩展名。
pub fn detect_existing_archive(path: &Path) -> Result<ArchiveFormat, ArchiveError> {
    if !path.exists() {
        return Err(ArchiveError::other(format!("归档文件不存在: {}", path.display())));
    }
    detect_format(path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    struct DetectCase {
        name: &'static str,
        path: &'static str,
        expect: Result<ArchiveFormat, ()>,
    }

    #[test]
    fn table_driven_detect_by_name() {
        let cases = [
            DetectCase {
                name: "zip",
                path: "test.zip",
                expect: Ok(ArchiveFormat::Zip),
            },
            DetectCase {
                name: "tar.gz",
                path: "a.tar.gz",
                expect: Ok(ArchiveFormat::TarGz),
            },
            DetectCase {
                name: "tgz",
                path: "a.tgz",
                expect: Ok(ArchiveFormat::TarGz),
            },
            DetectCase {
                name: "tar.bz2",
                path: "a.tar.bz2",
                expect: Ok(ArchiveFormat::TarBz2),
            },
            DetectCase {
                name: "tar.xz",
                path: "a.tar.xz",
                expect: Ok(ArchiveFormat::TarXz),
            },
            DetectCase {
                name: "plain tar",
                path: "a.tar",
                expect: Ok(ArchiveFormat::Tar),
            },
            DetectCase {
                name: "7z",
                path: "pkg.7z",
                expect: Ok(ArchiveFormat::SevenZ),
            },
            DetectCase {
                name: "rar",
                path: "a.rar",
                expect: Ok(ArchiveFormat::Rar),
            },
        ];

        for case in cases {
            let result = detect_format_by_name(Path::new(case.path));
            match case.expect {
                Ok(fmt) => assert_eq!(result.unwrap(), fmt, "case {}", case.name),
                Err(()) => assert!(result.is_err(), "case {}", case.name),
            }
        }
    }

    #[test]
    fn compress_label_parses_7z_and_rar() {
        assert_eq!(
            ArchiveFormat::from_compress_label("7z").unwrap(),
            ArchiveFormat::SevenZ
        );
        assert_eq!(
            ArchiveFormat::from_compress_label("rar").unwrap(),
            ArchiveFormat::Rar
        );
        assert!(ArchiveFormat::SevenZ.supports_compress_create());
        assert!(!ArchiveFormat::SevenZ.supports_append());
    }

    #[test]
    fn magic_mismatch_returns_format_error() {
        let tmp = TempDir::new().unwrap();
        let fake = tmp.path().join("wrong.tar.bz2");
        std::fs::write(&fake, b"PK\x03\x04not a bzip2").unwrap();
        assert!(matches!(
            detect_format(&fake),
            Err(ArchiveError::FormatMismatch { .. })
        ));
    }

    #[test]
    fn plain_tar_no_magic_required() {
        let tmp = TempDir::new().unwrap();
        let archive = tmp.path().join("plain.tar");
        // 最小 ustar 头（非完整 tar，但 magic 检测应通过）
        std::fs::write(&archive, vec![0u8; 512]).unwrap();
        assert_eq!(detect_format(&archive).unwrap(), ArchiveFormat::Tar);
    }
}
