import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

/** The page colour behind everything (warm ivory, or the children's sky blue). */
export function Backdrop() {
  const t: any = useTheme();
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: t.colors.background }]} />;
}
