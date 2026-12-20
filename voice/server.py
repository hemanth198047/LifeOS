"""Optional self-hosted voice server for Livoriyo (own-voice companion). Wraps Coqui XTTS-v2 behind the tiny Livoriyo protocol:
   POST /v1/voices  (multipart 'audio')      -> {"voice_id": "..."}
   POST /v1/speak   {"voice_id","text"}      -> audio/wav
   DELETE /v1/voices/{id}
No data leaves this container. NOT tested in the Livoriyo sandbox (no model weights there). XTTS-v2 is under the Coqui Public Model License (non-commercial): check it fits your use."""
import io, os, uuid, subprocess, tempfile, wave
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

DATA = "/data/voices"; os.makedirs(DATA, exist_ok=True)
app = FastAPI(); _tts = None
def tts():
    global _tts
    if _tts is None:
        if os.environ.get("COQUI_TOS_AGREED") != "1": raise HTTPException(503, "Set COQUI_TOS_AGREED=1 after reading the model licence")
        from TTS.api import TTS
        _tts = TTS("tts_models/multilingual/multi-dataset/xtts_v2")
    return _tts
class Say(BaseModel): voice_id: str; text: str
@app.post("/v1/voices")
async def create(audio: UploadFile = File(...)):
    vid = uuid.uuid4().hex; raw = os.path.join(DATA, vid + ".in"); out = os.path.join(DATA, vid + ".wav")
    open(raw, "wb").write(await audio.read())
    r = subprocess.run(["ffmpeg", "-y", "-i", raw, "-ac", "1", "-ar", "22050", out], capture_output=True); os.remove(raw)
    if r.returncode: raise HTTPException(400, "unreadable audio")
    return {"voice_id": vid}
@app.post("/v1/speak")
def speak(s: Say):
    p = os.path.join(DATA, os.path.basename(s.voice_id) + ".wav")
    if not os.path.exists(p): raise HTTPException(404, "unknown voice")
    buf = tempfile.NamedTemporaryFile(suffix=".wav", delete=False); buf.close()
    tts().tts_to_file(text=s.text[:600], speaker_wav=p, language="en", file_path=buf.name)
    data = open(buf.name, "rb").read(); os.remove(buf.name); return Response(data, media_type="audio/wav")
@app.delete("/v1/voices/{vid}")
def delete(vid: str):
    p = os.path.join(DATA, os.path.basename(vid) + ".wav")
    if os.path.exists(p): os.remove(p)
    return {"ok": True}
