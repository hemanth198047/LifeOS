# Open-Source and Third-Party Resource Registry

Date: 2026-12-19. Status: **V** = checked on a live source in A0; **U** = from general knowledge, must be verified (licence file, maintenance, security) before adoption in the batch that uses it. Nothing here is adopted until its batch records "Adopted" with the checked licence. Required fields (spec §5) are filled progressively; this table records the decision-critical ones.

## Decisions driven by verified facts
| Component | Purpose | Licence / terms | Status | Decision |
|---|---|---|---|---|
| Kokoro-82M (+ kokoro-js) | Local neural TTS, runs in browser (WASM/WebGPU) | Apache-2.0 weights and library; quantised ONNX about 86 MB; a timestamped variant gives word timing | V | **Primary offline TTS candidate (A3).** Check phonemizer dependency licence before bundling |
| Piper (active fork OHF-Voice/piper1-gpl) | Offline TTS | **GPL-3.0-or-later**; original rhasspy/piper (MIT) archived 6 Oct 2025; each voice has its own licence | V | **Do not bundle.** May be offered as user-installed local server (no redistribution) |
| eSpeak NG | Tiny fallback TTS | GPL-3.0 | V | Only as OS-provided fallback, not bundled |
| Vosk | Offline STT | Apache-2.0 | V | Candidate for low-power STT |
| sherpa-onnx | STT/TTS runtime for mobile/desktop | Apache-2.0 | V | Candidate for mobile voice (A3/A12) |
| whisper.cpp, faster-whisper | STT | MIT | U | Candidate; verify model licences |
| Rive runtime | Interactive 2D animation | Runtimes MIT; **editor exports require a paid plan (about $9/month) since 20 Oct 2025** | V | Optional, not a dependency. Default avatar = our own SVG + CSS/Motion state machine (zero cost) |
| Lottie (lottie-web), Motion, Reanimated | Animation | MIT (U); asset licences separate (LottieFiles items vary) | U | Use for effects; only our own or CC0/CC-BY assets |
| tldraw SDK | Whiteboard | **Production use needs a licence key; commercial licence is paid** | V | **Rejected** for production |
| Excalidraw | Whiteboard | MIT (one source) | V (weak) | Candidate for A10; re-verify licence file |
| Yjs, Socket.IO | Realtime sync | MIT | U | Candidates (A10) |
| LiveKit, Jitsi | Voice/video rooms | Apache-2.0 | U | Evaluate in A10; self-hosting has real operating cost |
| Stockfish / stockfish.js | Chess engine | **GPL-3.0** | V | Not bundled in the app. Use chess.js (BSD, U) + our own simple AI for children; strong engine only as separate, source-offered worker if ever needed |
| GeoGebra | Maths visualisation | **Non-commercial licence; commercial use needs agreement** (listed about $0.30/user/year) | V | **Link out only; never embed or redistribute** |
| PhET simulations | Science sims | CC BY 4.0 with attribution and visible logo; PhET FAQ also says commercial use needs a licence under their current model (conflicting) | V | **Link out** to phet.colorado.edu; do not embed until reviewed with PhET terms |
| Habitica | Reference only | GPL-3.0 code, CC-BY-SA art | V | Ideas only; no code/art reuse |
| Phaser, PixiJS, boardgame.io, Matter.js | Game engines | MIT | U | Prefer small purpose-built SVG/DOM game templates first; adopt boardgame.io for turn-based multiplayer if needed (A7/A10) |
| SymPy, math.js, KaTeX, Pint | Verified maths | BSD / Apache / MIT | U | Deterministic answer checking (A5/A7); KaTeX for display |

## External services (terms change; re-check at adoption)
| Service | Verified terms | Design consequence |
|---|---|---|
| OpenAlex API | Data CC0. API key **required since 13 Feb 2026**; free key gives $1/day usage budget | Per-user key or a server key with caching; show quota errors honestly |
| YouTube Data API | Default 10,000 units/day per project; search.list costs 100 units | About 100 searches/day per project. Cache aggressively, prefer curated channel lists, allow user-supplied key; never scrape |
| Gemini API free tier | Free for eligible models; **free-tier prompts may be used to improve Google products**; per-model limits not published, only in AI Studio | Child-safe mode must not route minors' content to training free tiers; warn adults (ADR-021 already marks Gemini as a public-data risk) |
| Khanmigo | Not an API we can use | Competitor only |

## Policy
Prefer MIT/Apache/BSD. GPL/AGPL components stay out of the shipped bundle unless the whole app is GPL-compatible (decision for the user). No asset (animation, voice, font, image) is used without its own licence recorded in this file. Voice models and animation files are licensed separately from engines (spec §7, §10).
