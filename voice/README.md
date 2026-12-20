# Own-voice server (optional, off by default)
Lets the companion speak in a voice the user recorded themselves. Free, self-hosted, no data leaves your machine.

- Start: `docker compose --profile voice up -d voice`, put `LIFEOS_VOICE_URL=http://voice:8000` and `COQUI_TOS_AGREED=1` (after reading the model licence) in `.env`, restart the backend.
- Needs: ~6 GB RAM, ~3 GB disk for the model; a GPU is strongly recommended. On CPU expect several seconds per sentence (Livoriyo caches repeated lines and falls back to the built-in voice if the server is slow or down).
- Licence: the default model (Coqui XTTS-v2) is non-commercial. Swap `server.py` for any model you may use; the protocol is three calls (see the file header).
- Status: written but not run in the Livoriyo test sandbox (no model weights). Treat as untested until you hear it.
- Alternative: paste your own ElevenLabs key in the Companion settings (your recording is then sent to that service, only after you agree).
