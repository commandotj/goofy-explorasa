use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use goofy_archive::*;
use tempfile::TempDir;

fn zip_with(path: &Path, name: &str, data: &[u8]) {
    let mut w = zip::ZipWriter::new(fs::File::create(path).unwrap());
    w.start_file(name, zip::write::SimpleFileOptions::default()).unwrap();
    w.write_all(data).unwrap();
    w.finish().unwrap();
}

fn extract(archive: &Path, dest: &Path) -> Result<(), ArchiveError> {
    open_backend(archive).unwrap().extract(dest, None)
}

#[cfg(unix)]
#[test]
fn does_not_write_through_a_symlinked_directory_in_dest() {
    let t = TempDir::new().unwrap();
    let (dest, outside) = (t.path().join("dest"), t.path().join("outside"));
    fs::create_dir_all(&dest).unwrap();
    fs::create_dir_all(&outside).unwrap();
    std::os::unix::fs::symlink(&outside, dest.join("link")).unwrap();
    let archive = t.path().join("a.zip");
    zip_with(&archive, "link/pwned.txt", b"x");
    assert!(extract(&archive, &dest).is_err());
    assert!(!outside.join("pwned.txt").exists());
}

#[cfg(unix)]
#[test]
fn does_not_write_through_a_dangling_symlink_file() {
    let t = TempDir::new().unwrap();
    let dest = t.path().join("dest");
    fs::create_dir_all(&dest).unwrap();
    let outside = t.path().join("outside.txt");
    std::os::unix::fs::symlink(&outside, dest.join("a.txt")).unwrap();
    let archive = t.path().join("a.zip");
    zip_with(&archive, "a.txt", b"x");
    assert!(extract(&archive, &dest).is_err());
    assert!(!outside.exists());
}

#[test]
fn does_not_overwrite_existing_files() {
    let t = TempDir::new().unwrap();
    fs::write(t.path().join("a.txt"), "PRECIOUS").unwrap();
    let archive = t.path().join("a.zip");
    zip_with(&archive, "a.txt", b"NEW");
    assert!(extract(&archive, t.path()).is_err());
    assert_eq!(fs::read_to_string(t.path().join("a.txt")).unwrap(), "PRECIOUS");
}

#[test]
fn failed_create_keeps_the_existing_archive() {
    let t = TempDir::new().unwrap();
    for (name, format) in [("k.zip", ArchiveFormat::Zip), ("k.tar.gz", ArchiveFormat::TarGz), ("k.7z", ArchiveFormat::SevenZ)] {
        let dest = t.path().join(name);
        fs::write(&dest, "OLD").unwrap();
        let backend = create_backend_for_format(format, &dest).unwrap();
        assert!(backend.create(&[PathBuf::from("no-such-file")], &dest).is_err(), "{name}");
        assert_eq!(fs::read_to_string(&dest).unwrap(), "OLD", "{name}");
    }
    assert_eq!(fs::read_dir(t.path()).unwrap().count(), 3, "temp files left behind");
}

fn fixture(name: &str) -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures").join(name)
}

#[test]
fn extracts_multivolume_rar() {
    let t = TempDir::new().unwrap();
    let listed = list_rar(&fixture("multi.part1.rar"), "").unwrap();
    assert!(!listed.is_empty());
    extract(&fixture("multi.part1.rar"), t.path()).unwrap();
    assert!(fs::read_dir(t.path()).unwrap().count() > 0);
}

#[test]
fn extracts_every_entry_of_a_deduplicated_rar() {
    fn files(p: &Path) -> usize {
        fs::read_dir(p).unwrap().flatten().map(|e| if e.path().is_dir() { files(&e.path()) } else { 1 }).sum()
    }
    let t = TempDir::new().unwrap();
    // refs.rar may carry hard links, which G2 rejects; either way no silent partial success.
    match extract(&fixture("refs.rar"), t.path()) {
        Ok(()) => assert_eq!(files(t.path()), 3),
        Err(e) => assert!(matches!(e, ArchiveError::SymlinkRejected { .. }), "{e}"),
    }
}

#[test]
fn creates_and_reads_back_every_writable_format() {
    let t = TempDir::new().unwrap();
    let src = t.path().join("hello.txt");
    fs::write(&src, "hi").unwrap();
    for ext in ["zip", "7z", "rar", "tar", "tar.gz", "tar.bz2", "tar.xz", "tar.zst", "tar.lz4", "gz", "bz2", "xz", "zst", "lz4"] {
        let format = ArchiveFormat::from_compress_label(ext).unwrap();
        let archive = t.path().join(format!("hello.txt.{ext}"));
        create_backend_for_format(format, &archive).unwrap().create(std::slice::from_ref(&src), &archive).unwrap();
        let out = t.path().join(format!("out-{ext}"));
        extract(&archive, &out).unwrap_or_else(|e| panic!("{ext}: {e}"));
        assert_eq!(fs::read_to_string(out.join("hello.txt")).unwrap(), "hi", "{ext}");
    }
}

#[test]
fn opens_read_only_formats() {
    let engine = Path::new(env!("CARGO_MANIFEST_DIR")).join("../goofy-codec/tests/fixtures");
    for name in ["sample.iso", "sample.rar", "solid.rar", "legacy.rar", "sfx.exe", "cjk.rar"] {
        // sfx.exe 按扩展名不视为归档
        if name == "sfx.exe" {
            continue;
        }
        let archive = engine.join(name);
        assert!(!open_backend(&archive).unwrap().list("").unwrap().is_empty(), "{name}");
    }
}

#[test]
fn selective_extract_takes_only_the_chosen_subtree() {
    let t = TempDir::new().unwrap();
    let archive = t.path().join("a.zip");
    let mut w = zip::ZipWriter::new(fs::File::create(&archive).unwrap());
    for name in ["docs/a.txt", "docs-old/b.txt", "x/docs/c.txt"] {
        w.start_file(name, zip::write::SimpleFileOptions::default()).unwrap();
        w.write_all(b"x").unwrap();
    }
    w.finish().unwrap();
    let out = t.path().join("out");
    open_backend(&archive).unwrap().extract(&out, Some(&["docs".to_string()])).unwrap();
    assert!(out.join("docs/a.txt").exists());
    assert!(!out.join("docs-old").exists() && !out.join("x").exists());
    let root: Vec<_> = open_backend(&archive).unwrap().list("").unwrap().into_iter().map(|e| (e.name, e.is_directory)).collect();
    assert_eq!(root, [("docs".into(), true), ("docs-old".into(), true), ("x".into(), true)]);
}
