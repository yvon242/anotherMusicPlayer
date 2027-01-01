//! Parcours des fichiers audio et lecture de leurs métadonnées.

use crate::playlist;
use lofty::{config::ParseOptions, file::TaggedFile, picture::PictureType, prelude::*, probe::Probe};
use rayon::prelude::*;
use serde::Serialize;
use std::path::{Path, PathBuf};
use walkdir::WalkDir;

/// Formats décodés par WebView2.
const AUDIO: &[&str] = &["mp3", "flac", "m4a", "aac", "ogg", "oga", "opus", "wav"];

pub type Cover = Vec<u8>;

#[derive(Serialize)]
pub struct Track {
    pub path: PathBuf,
    pub title: String,
    pub artist: String,
    pub album: String,
    pub duration: f64,
}

#[derive(Serialize)]
pub struct ScanResult {
    pub tracks: Vec<Track>,
    /// Fichiers introuvables ou dans un format non pris en charge.
    pub skipped: usize,
}

fn is_audio(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| AUDIO.iter().any(|a| e.eq_ignore_ascii_case(a)))
}

pub fn scan(paths: &[PathBuf]) -> ScanResult {
    let mut files = Vec::new();
    let mut skipped = 0;
    let mut add = |p: PathBuf, files: &mut Vec<PathBuf>| {
        if is_audio(&p) && p.is_file() {
            files.push(p)
        } else {
            skipped += 1
        }
    };
    for path in paths {
        if path.is_dir() {
            files.extend(
                WalkDir::new(path)
                    .sort_by_file_name()
                    .into_iter()
                    .flatten()
                    .filter(|e| e.file_type().is_file() && is_audio(e.path()))
                    .map(|e| e.into_path()),
            );
        } else if playlist::is_playlist(path) {
            match std::fs::read(path) {
                Ok(bytes) => {
                    let base = path.parent().unwrap_or(Path::new(""));
                    playlist::parse(&bytes, base).into_iter().for_each(|p| add(p, &mut files));
                }
                Err(_) => add(path.clone(), &mut files),
            }
        } else {
            add(path.clone(), &mut files);
        }
    }
    ScanResult { tracks: files.into_par_iter().map(read_track).collect(), skipped }
}

fn read_tags(path: &Path, with_cover: bool) -> Option<TaggedFile> {
    Probe::open(path)
        .ok()?
        .options(ParseOptions::new().read_cover_art(with_cover))
        .guess_file_type()
        .ok()?
        .read()
        .ok()
}

fn read_track(path: PathBuf) -> Track {
    let file = read_tags(&path, false);
    let tag = file.as_ref().and_then(|f| f.primary_tag().or_else(|| f.first_tag()));
    let text = |v: Option<std::borrow::Cow<str>>| v.map(|s| s.trim().to_string()).unwrap_or_default();
    let mut title = text(tag.and_then(|t| t.title()));
    if title.is_empty() {
        title = path.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    }
    Track {
        title,
        artist: text(tag.and_then(|t| t.artist())),
        album: text(tag.and_then(|t| t.album())),
        duration: file.as_ref().map_or(0.0, |f| f.properties().duration().as_secs_f64()),
        path,
    }
}

/// Pochette intégrée au fichier, sinon image « cover / folder / front » du dossier.
pub fn cover(path: &Path) -> Option<Cover> {
    if let Some(file) = read_tags(path, true) {
        let pictures: Vec<_> = file.tags().iter().flat_map(|t| t.pictures()).collect();
        let best = pictures
            .iter()
            .find(|p| p.pic_type() == PictureType::CoverFront)
            .or(pictures.first());
        if let Some(p) = best {
            return Some(p.data().to_vec());
        }
    }
    let dir = path.parent()?;
    ["cover", "folder", "front"]
        .iter()
        .flat_map(|n| ["jpg", "jpeg", "png", "webp"].map(|e| dir.join(format!("{n}.{e}"))))
        .find_map(|p| std::fs::read(p).ok())
}

#[cfg(test)]
mod tests {
    use super::*;
    use lofty::{config::WriteOptions, picture::{MimeType, Picture}, tag::{Tag, TagType}};

    /// WAV mono 8 kHz : un accord dont la hauteur dépend de `freq`.
    fn write_wav(path: &Path, secs: u32, freq: f32) {
        let n = secs * 8000;
        let mut b = Vec::new();
        b.extend(b"RIFF");
        b.extend((36 + n * 2).to_le_bytes());
        b.extend(b"WAVEfmt ");
        b.extend(16u32.to_le_bytes());
        b.extend([1, 0, 1, 0]);
        b.extend(8000u32.to_le_bytes());
        b.extend(16000u32.to_le_bytes());
        b.extend([2, 0, 16, 0]);
        b.extend(b"data");
        b.extend((n * 2).to_le_bytes());
        for i in 0..n {
            let t = i as f32 / 8000.0 * std::f32::consts::TAU * freq;
            let s = (t.sin() + (t * 1.5).sin() + (t * 4.0).sin()) * 0.05;
            b.extend(((s * 32767.0) as i16).to_le_bytes());
        }
        std::fs::write(path, b).unwrap();
    }

    /// Avec AMP_FIXTURES=<dossier>, les fichiers sont conservés pour essayer l'application.
    #[test]
    fn reads_tags_cover_and_playlists() {
        let keep = std::env::var_os("AMP_FIXTURES").map(PathBuf::from);
        let dir = keep.clone().unwrap_or_else(|| std::env::temp_dir().join(format!("amp-{}", std::process::id())));
        std::fs::create_dir_all(&dir).unwrap();
        let tagged = dir.join("01 été #1.wav");
        write_wav(&tagged, 20, 220.0);
        write_wav(&dir.join("02 sans tags.wav"), 6, 330.0);
        let png = include_bytes!("../icons/128x128.png").to_vec();
        let mut tag = Tag::new(TagType::Id3v2);
        tag.set_title("Slow Sunset".into());
        tag.set_artist("Evening Waves".into());
        tag.set_album("First Light".into());
        tag.push_picture(Picture::new_unchecked(PictureType::CoverFront, Some(MimeType::Png), None, png.clone()));
        tag.save_to_path(&tagged, WriteOptions::default()).unwrap();
        let list = dir.join("liste.m3u8");
        std::fs::write(&list, "#EXTM3U\n02 sans tags.wav\nabsent.mp3\n").unwrap();

        let all = scan(&[dir.clone()]);
        assert_eq!(all.tracks.len(), 2);
        assert_eq!((all.tracks[0].title.as_str(), all.tracks[0].artist.as_str()), ("Slow Sunset", "Evening Waves"));
        assert_eq!(all.tracks[0].duration.round(), 20.0);
        assert_eq!(all.tracks[1].title, "02 sans tags");
        assert_eq!(cover(&tagged), Some(png));
        assert_eq!(cover(&all.tracks[1].path), None);
        let from_list = scan(&[list]);
        assert_eq!((from_list.tracks.len(), from_list.skipped), (1, 1));
        if keep.is_none() {
            std::fs::remove_dir_all(dir).unwrap();
        }
    }
}
