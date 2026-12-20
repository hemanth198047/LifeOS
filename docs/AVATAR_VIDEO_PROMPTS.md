# Animated avatar characters: how to make them

Livoriyo can show a character as two short looping video clips: **idle** (always playing) and **talk** (faded in while the companion speaks). The app ships **no** character clips; you make them. Nothing changes on screen until you add some.

## Steps
1. **Still portrait** with an image tool (Bing Image Creator, Leonardo, Ideogram, or any you like). Use the prompts below.
2. **Animate it** with an image-to-video tool (Kling, Hailuo, Hedra, Pika, Luma or similar). Make an *idle* clip and a *talk* clip, about 4-6 seconds each, camera locked, same framing in both.
3. **Prepare the clips** (square 512, H.264, no audio, small): `tools/prepare-avatar-video.sh clip.mp4 <id> idle --pingpong` and `... <id> talk --pingpong`. The ping-pong option plays forward then backward so the loop point does not jump.
4. **Register the character** by adding the line the script prints to `web/public/avatars/manifest.json` (`"type": "video"`, `idle`, `talk`, `poster`).
5. Pick it in Companion > Settings > "Animated characters" (it is also used on the sign-in page, first video entry wins).

## Rules for good clips
- Head and shoulders, **plain white or very light background**, face centred (the picture is cropped to a circle).
- Idle: "gentle idle, blinks, small head turn left and right, slight smile, locked camera, no zoom". Talk: "talking, natural mouth movement, subtle head motion, locked camera, no zoom".
- No text, logos, watermarks, hands covering the face. Keep each clip under about 2 MB.
- Describe a **style**, not a studio or a film. Some tools refuse brand names, and you want original characters.
- **Licence and terms:** check the tool's free-tier terms (watermarks, commercial use, who owns the output) before you ship or sell the app. Record where each clip came from in the manifest `license` field. Do not reuse another person's clip without permission.
- The talk clip is a loop, not true lip-sync. That is expected.

## Prompt pack: 12 original characters
Prefix every prompt with: *"cute 3D animated-film style portrait, soft lighting, smooth skin, big expressive eyes, plain white background, head and shoulders, looking at camera,"*

| id | Character |
|---|---|
| asha | young South Asian woman, long black hair with a small clip, warm smile, teal kurta |
| kofi | adult Black man, short natural hair, trimmed beard, calm smile, mustard shirt |
| mei | East Asian woman, shoulder-length bob with bangs, kind smile, soft pink blouse |
| lars | fair-skinned older man, grey hair, round glasses, gentle smile, blue cardigan |
| sofia | Latina woman, wavy dark hair, bright smile, red top |
| omar | Middle Eastern man, short dark hair, light stubble, friendly smile, white shirt |
| leila | woman in a soft headscarf, warm brown skin, gentle smile, lilac top |
| harpreet | Sikh man, turban, neat beard, friendly smile, navy shirt |
| rowan | androgynous young person, curly auburn hair, freckles, relaxed smile, green hoodie |
| amara | Black woman, voluminous afro, wide smile, orange top |
| ingrid | fair woman, blonde ponytail, light smile, denim jacket |
| tane | Polynesian young man, wavy black hair, easy smile, floral shirt |

A child-friendly cast for child mode should use the same recipe with clearly young, friendly, non-realistic characters. Appearance never changes what the companion is: it is always labelled as an AI.
