# Mixbox Studio

[![Latest release](https://img.shields.io/github/v/release/JUSTJINX-afk/mixbox-studio?include_prereleases&label=download&color=ff5a4e)](https://github.com/JUSTJINX-afk/mixbox-studio/releases)
[![Downloads](https://img.shields.io/github/downloads/JUSTJINX-afk/mixbox-studio/total?color=45b8ff)](https://github.com/JUSTJINX-afk/mixbox-studio/releases)
![Platforms](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-b28cff)

**Make beats. Edit audio. Play anything.** A free desktop music app that combines four tools in one window.

### [⬇ Download for Windows, macOS and Linux](https://justjinx-afk.github.io/mixbox-studio/#download)

![Mixbox Studio session view](docs/img/session.jpg)

| Pattern | Editor | Player |
|---|---|---|
| ![Step sequencer](docs/img/pattern.jpg) | ![Waveform editor](docs/img/editor.jpg) | ![Media player](docs/img/player.jpg) |

## Features

| View | What it does |
|---|---|
| **Session** | Clip launcher grid (5 tracks × 4 scenes) with quantized launching, scene launch, and a mixer: volume, pan, filter, reverb/delay sends, mute/solo, meters. |
| **Pattern** | Step sequencer for the drum rack (8 synthesized drums) and a piano roll for the bass/keys/lead synths. 1- or 2-bar clips, transpose, randomize. |
| **Editor** | Waveform audio editor: select, cut/copy/paste/delete/trim, undo/redo, fades, normalize, amplify, reverse, echo, speed change, tone/noise generator, zoom. Exports WAV and MP3. Can send audio to a session clip. |
| **Player** | Media player for audio and video: playlist, shuffle/repeat, A–B loop, speed, 10-band EQ with presets, subtitles (.srt/.vtt), fullscreen, spectrum visualizer. |

| **Samples** | Browser for the built-in **Digital Node** witch house sample pack: preview, search, open in the Editor or add to the session. The Pattern drum rack can switch to the Digital Node kit. |

The **record** button in the top bar captures the master output and opens it in the Editor.

## Phone and browser version

**[Open the web app](https://justjinx-afk.github.io/mixbox-studio/app/)**: no install needed, and it includes the Digital Node pack. It works on iPhone, Android and desktop browsers.

- **iPhone:** open it in Safari, tap Share, then "Add to Home Screen". If there's no sound, check that the silent switch is off.
- **Android:** open it in Chrome, tap ⋮, then "Install app".

### Installed iPhone app (sideload)

Prefer a real installed app over the browser version? Each release has an unsigned `.ipa`
([latest](https://github.com/JUSTJINX-afk/mixbox-studio/releases/latest)) you can sideload
with [Sideloadly](https://sideloadly.com) or [AltStore](https://altstore.io):

1. Download `Mixbox.Studio-*-ios-unsigned.ipa` from the releases page.
2. Open Sideloadly, plug in your iPhone, drag in the IPA, and sign in with your Apple ID.
3. On the phone: Settings → General → VPN & Device Management → trust your Apple ID.

Needs iOS 16 or newer. With a free Apple ID the app expires after 7 days and you re-sign it
(AltStore can refresh it automatically). The IPA is built unsigned in CI by
[`.github/workflows/ios.yml`](.github/workflows/ios.yml); your sideloading tool signs it.

On a phone, exports open the share sheet so you can save them to Files or send them anywhere. To build the web version yourself, run `npm run build:web`; the output goes to `site/`.

## Digital Node sample pack

41 witch house sounds (slow 808s, cathedral snares, trap hat rolls, ghost choirs, cursed bells, drones, glitches and loops), all 70 BPM in A minor. Every sound is synthesized from code by [`tools/make-digital-node.js`](tools/make-digital-node.js), so the pack is original and royalty-free. It ships inside every installer and as `Digital-Node-Sample-Pack.zip` on each release.

```bash
npm run samples   # regenerate samples/Digital Node/
```

## Run from source

```bash
npm install
npm start
```

## Build installers

| Platform | Command | Output (in `dist/`) |
|---|---|---|
| Windows | `npm run dist:win` | `Mixbox Studio-<ver>-win-x64.exe` (installer) + portable `.exe` |
| macOS | `npm run dist:mac` | `.dmg` for Intel (x64) and Apple Silicon (arm64) |
| Linux | `npm run dist:linux` | `.AppImage` and `.deb` |

A `.dmg` can only be built on a Mac, and Windows builds are most reliable on Windows. The easy way to get every format is the GitHub Actions workflow:

```bash
git tag v0.1.0
git push origin v0.1.0
```

That builds on Windows, macOS and Linux runners and attaches every installer to a GitHub Release.

### Verifying downloads

Every release is built by GitHub Actions from this repository's public code, and each file gets a signed [build attestation](https://github.com/JUSTJINX-afk/mixbox-studio/attestations) plus an entry in `SHA256SUMS.txt`.

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing                              # file wasn't altered
gh attestation verify "Mixbox.Studio-0.2.0-win-x64-Setup.exe" --repo JUSTJINX-afk/mixbox-studio  # built from this code
```

### Code signing

The installers aren't code-signed yet, so Windows SmartScreen warns on first launch ("More info → Run anyway") and macOS asks you to right-click → Open.

- **macOS:** needs an Apple Developer Program membership (US$99/year), a *Developer ID Application* certificate and notarization (`APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, `APPLE_TEAM_ID`).
- **Windows:** certificates now live on hardware tokens or in the cloud, so a downloadable `.pfx` no longer works. Options: Azure Trusted Signing, a cloud certificate from a CA, or free signing for open-source projects via the SignPath Foundation.

## Keyboard

- **Space**: play/stop (session), play selection (editor), play/pause (player)
- **Ctrl/Cmd + Z / Y / X / C / V / A**, **Delete**: editing in the Editor
- **← / →**: seek ±5 s, **↑ / ↓**: volume, **F**: fullscreen in the Player
- **Ctrl/Cmd + 1–4**: switch views, **Ctrl/Cmd + O**: open media, **Ctrl/Cmd + S**: save project
