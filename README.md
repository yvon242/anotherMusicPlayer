# Another Music Player

A small, minimalist player for your local music files on Windows: one frameless card, cover art, and an animated background.

![The player with the Waves background](docs/waves.png)

| Aurora | Spectrum |
|---|---|
| ![Aurora background](docs/aurora.png) | ![Spectrum background](docs/spectrum.png) |

## Features

- Plays MP3, FLAC, M4A (AAC), OGG, Opus and WAV files
- Drag and drop files, folders or M3U/M3U8 playlists
- Cover art from the file's tags, or from a `cover`, `folder` or `front` image next to it
- Five backgrounds (waves, aurora, particles, spectrum, still), optionally tinted with the cover's colors
- Audio output selection inside the app
- Queue, shuffle, repeat, and media key support
- Always-on-top mode; window position, queue and playback position are remembered

Animated backgrounds are capped at 30 fps and stop drawing when playback is paused or the window is minimized.

The interface is in French when Windows is displayed in French, and in English otherwise.

## Install

Download the installer from the [latest release](https://github.com/yvon242/anotherMusicPlayer/releases/latest) and run it.

The installer is not code-signed, so Windows SmartScreen may show a warning. The app is developed and tested on Windows 11 and uses the Microsoft Edge WebView2 runtime, which Windows 11 includes.

## Usage

Drop music onto the window, or open the queue (bottom right) to add files or a folder. Window controls and settings appear when you hover over the card. Drag the card from any empty area to move it.

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `←` / `→` | Back / forward 5 seconds |
| `↑` / `↓` | Volume up / down |
| `M` | Mute |
| `Esc` | Close the open panel |

## Limitations

- WMA and ALAC files are not supported.
- WebView2 only lists audio outputs for pages that have microphone permission. The app grants that permission to itself to show the list; it never opens the microphone.

## Build from source

You need [Node.js](https://nodejs.org/), [Rust](https://rustup.rs/) and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/).

```sh
npm install
npm run tauri dev     # run in development
npm run tauri build   # build the app and its installer
```

The installer is written to `src-tauri/target/release/bundle/nsis/`.

To run the checks:

```sh
npm run check
cd src-tauri && cargo test
```

## How it works

Built with [Tauri 2](https://tauri.app/), [Svelte 5](https://svelte.dev/) and Rust.

- `src/` is the interface: playback (Web Audio), WebGL backgrounds and settings.
- `src-tauri/src/` handles the file system: scanning folders, reading tags and covers with [lofty](https://github.com/Serial-ATA/lofty-rs), and reading and writing playlists.

## License

[MIT](LICENSE)
