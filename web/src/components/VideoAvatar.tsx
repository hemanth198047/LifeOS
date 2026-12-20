import { useEffect, useRef } from 'react';
import type { AvatarEntry } from './avatarManifest';

/**
 * A character made of two short looping clips (made outside the app, see docs/AVATAR_VIDEO_PROMPTS.md):
 * 'idle' always loops; 'talk' is faded in while the companion speaks. Both stay mounted so there is never a black frame.
 * The clips are a loop, not real lip-sync. With motion off (or while resting) only the poster / first frame shows.
 */
export default function VideoAvatar({ entry, size, speaking, motion, onFail }: { entry: AvatarEntry; size: number; speaking: boolean; motion: boolean; onFail: () => void }) {
  const idle = useRef<HTMLVideoElement>(null), talk = useRef<HTMLVideoElement>(null);
  const poster = entry.poster ? `/avatars/${entry.poster}` : undefined;
  const talkOn = speaking && motion && !!entry.talk;
  useEffect(() => {   // the error can fire before React has attached its handler, so also look at the element itself
    const a = idle.current; if (!a) return;
    if (a.error) onFail();
    a.addEventListener('error', onFail); return () => a.removeEventListener('error', onFail);
  }, [onFail]);
  useEffect(() => {
    const a = idle.current;
    if (a) { if (motion) a.play().catch(() => { /* autoplay refused: the poster stays */ }); else a.pause(); }
  }, [motion]);
  useEffect(() => {
    const b = talk.current; if (!b) return;
    if (talkOn) { b.currentTime = 0; b.play().catch(() => { /* ignore */ }); } else b.pause();
  }, [talkOn]);
  const layer = (opacity: number): React.CSSProperties => ({ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity, transition: 'opacity .25s ease' });
  return (
    <div style={{ position: 'relative', width: size, height: size, borderRadius: '50%', overflow: 'hidden', background: '#fff', lineHeight: 0 }} data-video-avatar={entry.id} data-talking={talkOn ? 'true' : 'false'}>
      <video ref={idle} src={`/avatars/${entry.idle}`} poster={poster} muted loop playsInline autoPlay={motion} preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true" style={layer(1)} data-layer="idle" />
      {entry.talk && <video ref={talk} src={`/avatars/${entry.talk}`} poster={poster} muted loop playsInline preload="auto" disablePictureInPicture tabIndex={-1} aria-hidden="true" style={layer(talkOn ? 1 : 0)} data-layer="talk" />}
    </div>
  );
}
