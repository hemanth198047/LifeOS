import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from 'react-native-paper';
import { mix } from '../experience';

/** Soft multi-colour page background behind every screen. Plain when the theme is Minimalist or focus mode is on. */
export function Backdrop() {
  const t: any = useTheme(); const dark = t.dark; const p: string = t.colors.primary; const a: string = t.colors.secondary;
  const colors = t.colors.flat ? [t.colors.background, t.colors.background] : dark ? [mix('#12131C', p, 0.22), mix('#12131C', a, 0.14), '#12131C'] : [mix('#FFFFFF', p, 0.2), mix('#FFFFFF', a, 0.14), '#FFF7FB'];
  return <LinearGradient pointerEvents="none" colors={colors as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />;
}
