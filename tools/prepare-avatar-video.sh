#!/usr/bin/env bash
# Turn a clip from an AI video tool into a small, loop-friendly avatar clip.
#   tools/prepare-avatar-video.sh <input.mp4> <id> <idle|talk> [--pingpong]
# Writes web/public/avatars/<id>-<idle|talk>.mp4 (square 512, H.264, no audio, faststart) and, for idle, <id>.jpg poster.
# --pingpong plays the clip forward then backward so the loop point is not visible.
set -euo pipefail
in="${1:?input file}"; id="${2:?id (a-z0-9, max 24)}"; kind="${3:?idle or talk}"; pp="${4:-}"
[[ "$id" =~ ^[a-z0-9]{1,24}$ ]] || { echo "id must be 1-24 chars a-z 0-9" >&2; exit 1; }
[[ "$kind" == idle || "$kind" == talk ]] || { echo "kind must be idle or talk" >&2; exit 1; }
out="$(cd "$(dirname "$0")/.." && pwd)/web/public/avatars"; mkdir -p "$out"
vf="crop='min(iw,ih)':'min(iw,ih)',scale=512:512:flags=lanczos,format=yuv420p"
if [[ "$pp" == "--pingpong" ]]; then
  ffmpeg -y -v error -i "$in" -an -filter_complex "[0:v]${vf},split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[v]" -map "[v]" -c:v libx264 -crf 26 -preset slow -movflags +faststart "$out/$id-$kind.mp4"
else
  ffmpeg -y -v error -i "$in" -an -vf "$vf" -c:v libx264 -crf 26 -preset slow -movflags +faststart "$out/$id-$kind.mp4"
fi
[[ "$kind" == idle ]] && ffmpeg -y -v error -i "$in" -frames:v 1 -vf "$vf" -q:v 3 "$out/$id.jpg"
ls -lh "$out/$id-$kind.mp4"
echo "Now add/extend this entry in web/public/avatars/manifest.json:"
echo "  { \"id\": \"$id\", \"name\": \"Name\", \"type\": \"video\", \"idle\": \"$id-idle.mp4\", \"talk\": \"$id-talk.mp4\", \"poster\": \"$id.jpg\", \"gender\": \"feminine\", \"license\": \"where the clip came from\" }"
