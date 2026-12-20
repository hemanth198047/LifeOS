# 3D avatar models (GLB)
Drop compatible `.glb` files here and list them in `manifest.json` (id: lowercase letters/digits, max 24). The player (`web/src/components/Avatar3D.tsx`) needs:
- a humanoid with bones named `Head` (and optionally `Neck`, `LeftEye`, `RightEye`),
- face morph targets with ARKit / Ready Player Me names: `eyeBlinkLeft/Right`, `eyeLook{In,Out,Up,Down}{Left,Right}`, `jawOpen`, `mouthSmileLeft/Right`, `viseme_*` (any missing one is simply skipped).
Free ways to make one: Avaturn (photo to avatar), PlayerZero, Blender + MPFB (CC0), or a commissioned model. CHECK each service's licence for commercial use; `brunette.glb` from the TalkingHead repo is CC BY-NC (not included).
Shrink big files first: `node tools/optimize-avatar.mjs in.glb out.glb` (keeps only the face targets the player uses, compresses textures and geometry).

# Video characters (idle + talk clips)
Entries with `"type": "video"` use two short looping clips instead of a model: `idle` (always plays) and `talk` (shown while the companion speaks), plus an optional `poster`. Make them with `tools/prepare-avatar-video.sh`; the full recipe and a 12-character prompt pack are in `docs/AVATAR_VIDEO_PROMPTS.md`. Keep each clip small (about 2 MB) and record where it came from in `license`.
