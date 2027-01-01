//! Goofy 归档域：ZIP / TAR 系列检测、列表、解压、创建（RFC-019 V0）。

mod backend;
mod detect;
mod engine;
mod entry;
mod error;
mod extensions;
mod path_util;
mod rar_backend;
mod tar_backend;
#[cfg(test)]
mod test_support;
mod zip_backend;

pub use backend::{
    append_named_to_archive, append_to_archive, create_backend_for_format, open_backend,
    ArchiveBackend, ArchiveReader, ArchiveWriter,
};
pub use detect::{
    detect_existing_archive, detect_format, detect_format_by_name, verify_archive_magic,
    ArchiveFormat,
};
pub use entry::ArchiveEntry;
pub use error::ArchiveError;
pub use extensions::{extension_from_name, SUPPORTED_ARCHIVE_EXTENSIONS};
pub use path_util::{autorename_in_set, entry_display_name, is_direct_child};
pub use rar_backend::{create_rar, extract_rar, list_rar};
pub use tar_backend::{
    append_named_to_tar_format, append_to_tar_format, create_tar_format, extract_tar, list_tar,
};
pub use zip_backend::{append_named_to_zip, append_to_zip, create_zip, extract_zip, list_zip};

#[cfg(test)]
mod integration_tests {
    use super::*;
    use tempfile::TempDir;

    struct RoundTripCase {
        label: &'static str,
        archive_name: &'static str,
        format: ArchiveFormat,
    }

    /// G3：表驱动 round-trip（create → list → extract）
    #[test]
    fn table_driven_round_trip_all_formats() {
        let cases = [
            RoundTripCase {
                label: "zip",
                archive_name: "rt.zip",
                format: ArchiveFormat::Zip,
            },
            RoundTripCase {
                label: "tar.gz",
                archive_name: "rt.tar.gz",
                format: ArchiveFormat::TarGz,
            },
            RoundTripCase {
                label: "tar.bz2",
                archive_name: "rt.tar.bz2",
                format: ArchiveFormat::TarBz2,
            },
            RoundTripCase {
                label: "tar.xz",
                archive_name: "rt.tar.xz",
                format: ArchiveFormat::TarXz,
            },
            RoundTripCase {
                label: "tar",
                archive_name: "rt.tar",
                format: ArchiveFormat::Tar,
            },
        ];

        for case in cases {
            let tmp = TempDir::new().unwrap();
            test_support::setup_fixture_tree(&tmp);
            let archive = tmp.path().join(case.archive_name);
            let sources = vec![test_support::hello_source(&tmp)];

            let backend = create_backend_for_format(case.format, &archive).unwrap();
            ArchiveWriter::create(&backend, &sources, &archive).unwrap();

            let opened = open_backend(&archive).unwrap();
            let listed = ArchiveReader::list(&opened, "").unwrap();
            assert!(
                listed.iter().any(|e| e.name == "hello.txt"),
                "{} list failed",
                case.label
            );

            let out = tmp.path().join("extracted");
            ArchiveReader::extract(&opened, &out, None).unwrap();
            let content = std::fs::read_to_string(out.join("hello.txt")).unwrap();
            assert_eq!(content, "Hello World", "{} extract failed", case.label);
        }
    }

    #[test]
    fn open_backend_zip_slip_via_trait() {
        let tmp = TempDir::new().unwrap();
        let archive = tmp.path().join("evil.zip");
        let dest = tmp.path().join("dest");
        std::fs::create_dir_all(&dest).unwrap();

        use std::fs::File;
        use std::io::Write;
        use zip::write::SimpleFileOptions;
        use zip::ZipWriter;

        let file = File::create(&archive).unwrap();
        let mut writer = ZipWriter::new(file);
        let options = SimpleFileOptions::default();
        writer.start_file("../pwn.txt", options).unwrap();
        writer.write_all(b"x").unwrap();
        writer.finish().unwrap();

        let backend = open_backend(&archive).unwrap();
        assert!(matches!(
            backend.extract(&dest, None),
            Err(ArchiveError::ZipSlip { .. })
        ));
    }
}
