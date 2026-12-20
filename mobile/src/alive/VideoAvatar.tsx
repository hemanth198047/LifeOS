import React, { useEffect } from 'react';
import { Image, View } from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import type { AvatarEntry } from './avatarManifest';

/** Idle clip always loops; the talk clip is shown while the companion speaks. With motion off only the poster shows. Not real lip-sync. */
export default function VideoAvatar({ entry, base, size, speaking, motion, onFail }: { entry: AvatarEntry; base: string; size: number; speaking: boolean; motion: boolean; onFail: () => void }) {
  const idle = useVideoPlayer(motion ? `${base}/avatars/${entry.idle}` : null, (p) => { p.loop = true; p.muted = true; p.play(); });
  const talkOn = speaking && motion && !!entry.talk;
  const talk = useVideoPlayer(motion && entry.talk ? `${base}/avatars/${entry.talk}` : null, (p) => { p.loop = true; p.muted = true; });
  useEffect(() => { const s = idle.addListener('statusChange', (e: { status: string }) => { if (e.status === 'error') onFail(); }); return () => s.remove(); }, [idle, onFail]);
  useEffect(() => { if (!entry.talk) return; if (talkOn) { talk.currentTime = 0; talk.play(); } else talk.pause(); }, [talkOn, talk, entry.talk]);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', backgroundColor: '#fff' }}>
      {entry.poster && <Image source={{ uri: `${base}/avatars/${entry.poster}` }} style={{ position: 'absolute', width: size, height: size }} resizeMode="cover" accessibilityElementsHidden importantForAccessibility="no" />}
      {motion && <VideoView player={idle} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} style={{ position: 'absolute', width: size, height: size }} />}
      {motion && entry.talk && <VideoView player={talk} nativeControls={false} contentFit="cover" allowsPictureInPicture={false} style={{ position: 'absolute', width: size, height: size, opacity: talkOn ? 1 : 0 }} />}
    </View>
  );
}
