import React, { useEffect, useState } from 'react';
import { Image, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import type { AvatarEntry } from './avatarManifest';

/** Below this size an avatar is just its still picture: phones only have a few video decoders, and tiny avatars (the floating button) would use them up. */
export const MIN_VIDEO_SIZE = 56;

/** Idle clip loops; the talk clip is only loaded while the companion speaks. With motion off, a small size, or a clip that will not play, the character's still picture shows instead (never a different character). Not real lip-sync. */
export default function VideoAvatar({ entry, base, size, speaking, motion }: { entry: AvatarEntry; base: string; size: number; speaking: boolean; motion: boolean }) {
  const [failed, setFailed] = useState(false); const play = motion && size >= MIN_VIDEO_SIZE && !failed;
  const idle = useVideoPlayer(play ? `${base}/avatars/${entry.idle}` : null, (p) => { p.loop = true; p.muted = true; p.play(); });
  const talkOn = play && speaking && !!entry.talk;
  const talk = useVideoPlayer(talkOn ? `${base}/avatars/${entry.talk}` : null, (p) => { p.loop = true; p.muted = true; p.play(); });
  useEffect(() => { const s = idle.addListener('statusChange', (e: { status: string }) => { if (e.status === 'error') setFailed(true); }); return () => s.remove(); }, [idle]);
  const box = { position: 'absolute' as const, width: size, height: size };
  return (
    // pointerEvents none: the native video surface must never swallow taps meant for the button around it
    <View pointerEvents="none" style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#fff' }}>
      {entry.poster && <Image source={{ uri: `${base}/avatars/${entry.poster}` }} style={box} resizeMode="cover" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />}
      {play && <VideoView player={idle} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} surfaceType="textureView" style={box} />}
      {talkOn && <VideoView player={talk} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} surfaceType="textureView" style={box} />}
    </View>
  );
}
