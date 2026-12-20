import React from 'react';
import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from 'react-native-paper';
import { mix } from '../experience';

/** Soft multi-colour page background behind every screen. Plain when the theme is Minimalist or focus mode is on. */
export function Backdrop() {
  const t: any = useTheme(); const dark = t.dark; const p: string = t.colors.primary; const a: string = t.colors.secondary;
  const colors = t.colors.flat ? [t.colors.background, t.colors.background] : dark ? [mix('#12131C', p, 0.10), '#12131C', '#12131C'] : [mix('#F7F8FC', p, 0.07), '#F7F8FC', '#F7F8FC'];
  return <LinearGradient pointerEvents="none" colors={colors as any} start={{ x: 0, y: 0 }} end={{ x: 0, y: 0.5 }} style={StyleSheet.absoluteFill} />;
}
