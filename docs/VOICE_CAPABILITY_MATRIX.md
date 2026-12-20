# Voice Capability Matrix (ALIVE §10)

Date: 2026-12-19. **Status:** the code path was tested only with a simulated speech engine in headless Chrome (unit tests + browser test). Nothing below was tested on real Windows, macOS, Linux, Android or iOS devices. Platform rows are from general knowledge and must be verified on devices (KI-042).

## What is implemented (A3)
| Capability | How | Offline | Cost | Notes |
|---|---|---|---|---|
| Speak replies | Browser `speechSynthesis` (platform voices) | Usually yes for installed OS voices; some browsers use cloud voices | Free | Chunked sentences; markdown/links/emoji stripped; speed and pitch; voice picker |
| Lip-sync | Viseme guess from the word at each `boundary` event, timer fallback when the voice gives no boundaries | n/a | Free | Approximate, not phoneme-accurate; off when animation is off |
| Push-to-talk | Browser `SpeechRecognition` / `webkitSpeechRecognition`, press to start, one utterance | **No**: Chrome and Edge send audio to the vendor's servers (disclosed in settings) | Free | Off by default; blocked for safe-mode accounts until guardian approval (A11) |
| Fallback | Text chat always available; clear messages when speech is unsupported | | | |

## Expected browser/OS availability (unverified)
| | Windows | macOS | Linux | Android | iOS |
|---|---|---|---|---|---|
| Speech output | Chrome/Edge/Firefox: yes (system voices) | yes | depends on installed speech-dispatcher/eSpeak | Chrome: yes | Safari/Chrome (WebKit): yes |
| Speech input | Chrome/Edge: yes (online) | Safari/Chrome: yes | Chrome: yes (online); Firefox: not supported | Chrome: yes | Safari: partial; varies by iOS version |

## Offline engines evaluated (not built yet)
| Engine | Licence | Plan |
|---|---|---|
| Kokoro-82M via kokoro-js | Apache-2.0 (verified) | Planned as an opt-in "high-quality offline voice" (about 90 MB download, WebGPU/WASM). Not shipped because it cannot be tested in this environment. Also gives timestamps for real lip-sync |
| Vosk, sherpa-onnx, whisper.cpp | Apache-2.0 / Apache-2.0 / MIT (Vosk and sherpa verified, whisper.cpp unverified) | Offline speech-to-text for mobile/desktop in A12 |
| Piper (active fork), eSpeak NG | GPL | Not bundled (see OPEN_SOURCE_RESOURCE_REGISTRY.md) |

## Not built
Voice activity detection, interruption by speaking over the companion (the interrupt button stops it and listens), microphone/speaker selection, transcripts beyond the chat log, multi-language voice routing, real phoneme lip-sync, mobile voice.

## Conversation (added with companion presence)
Hands-free loop (listen, think, speak, listen again) on web (browser recogniser) and phone (development or store build only). Context-aware through the server. See `ALIVE_COMPANION_PRESENCE.md`. Not Verified on a real device.

## Own recorded voice (ADR-027)
| Capability | Web | Phone | Status |
|---|---|---|---|
| Record own voice with consent sentence | MediaRecorder | expo-audio | Implemented, fake-engine tested (web), typecheck only (phone) |
| Speak in that voice | server audio via HTMLAudioElement | expo-audio player | Implemented; real model quality unverified |
| Fallback to built-in voice | yes | yes | Tested (web) |
| Engines | self-hosted (optional) then user's paid key | same (server side) | Fake-tested |
| Adults only, delete, download | yes | yes | API tested |
