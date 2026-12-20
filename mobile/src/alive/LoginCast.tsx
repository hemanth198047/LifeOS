import React from 'react';
import { View } from 'react-native';
import { CompanionAvatar } from './parts';
import { PRESETS } from './personAvatar';
import { isVideo, useAvatars } from './avatarManifest';

/** A friendly row of animated people on the sign-in screen (they look around and blink by themselves). Decorative. */
const CAST = ['Lila', 'Haruto', 'Amara', 'Priya'];
export function LoginCast() {
  const clip = (useAvatars().list ?? []).find(isVideo)?.id;   // a video character, if the server has any, replaces the first flat one
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', justifyContent: 'center', gap: 12, marginBottom: 16 }}>
      {CAST.map((n, i) => <View key={n} style={{ marginTop: i % 2 ? 8 : 0 }}><CompanionAvatar kind="person" look={{ ...PRESETS.find((p) => p.name === n)!.look, ...(clip && i === 0 ? { model: clip } : {}) }} size={64} label={n} /></View>)}
    </View>
  );
}
