//! Lecture et écriture des playlists M3U / M3U8.

use serde::Deserialize;
use std::path::{Path, PathBuf};

#[derive(Deserialize)]
pub struct PlaylistEntry {
    pub path: PathBuf,
    pub title: String,
    pub artist: String,
    pub duration: f64,
}

pub fn is_playlist(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("m3u") || e.eq_ignore_ascii_case("m3u8"))
}

/// Chemins contenus dans une playlist, les relatifs étant résolus depuis `base`.
/// Les flux réseau sont ignorés.
pub fn parse(bytes: &[u8], base: &Path) -> Vec<PathBuf> {
    let bytes = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes);
    // Les anciens .m3u sont en général en Windows-1252.
    let text = match std::str::from_utf8(bytes) {
        Ok(s) => s.into(),
        Err(_) => encoding_rs::WINDOWS_1252.decode(bytes).0,
    };
    text.lines()
        .map(str::trim)
        .filter(|l| !l.is_empty() && !l.starts_with('#') && !l.contains("://"))
        .map(|l| base.join(l))
        .collect()
}

/// Écrit des chemins relatifs quand c'est possible, pour une playlist déplaçable.
pub fn to_m3u8(entries: &[PlaylistEntry], base: Option<&Path>) -> String {
    let one_line = |s: &str| s.replace(['\r', '\n'], " ");
    let mut out = String::from("#EXTM3U\n");
    for e in entries {
        let name = if e.artist.is_empty() {
            one_line(&e.title)
        } else {
            format!("{} - {}", one_line(&e.artist), one_line(&e.title))
        };
        let path = base.and_then(|b| e.path.strip_prefix(b).ok()).unwrap_or(&e.path);
        let mut path = path.to_string_lossy().into_owned();
        if path.starts_with('#') {
            path.insert_str(0, ".\\");
        }
        out += &format!("#EXTINF:{},{}\n{}\n", e.duration.round() as i64, name, path);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_relative_absolute_and_legacy_encoding() {
        let base = Path::new(r"C:\Musique");
        let got = parse(b"\xEF\xBB\xBF#EXTM3U\r\n#EXTINF:1,x\r\na\\b.mp3\r\n\r\nD:\\c.flac\r\nhttp://radio/x\r\n", base);
        assert_eq!(got, [PathBuf::from(r"C:\Musique\a\b.mp3"), PathBuf::from(r"D:\c.flac")]);
        assert_eq!(parse(b"\xE9t\xE9.mp3", base), [PathBuf::from(r"C:\Musique\été.mp3")]);
    }

    #[test]
    fn round_trips() {
        let base = Path::new(r"C:\Musique");
        let paths = [r"C:\Musique\#1 été.mp3", r"D:\x.flac"].map(PathBuf::from);
        let entries: Vec<_> = paths
            .iter()
            .map(|p| PlaylistEntry { path: p.clone(), title: "a\nb".into(), artist: String::new(), duration: 2.0 })
            .collect();
        let text = to_m3u8(&entries, Some(base));
        let got: Vec<PathBuf> = parse(text.as_bytes(), base).iter().map(|p| p.components().collect()).collect();
        assert_eq!(got, paths);
    }
}
