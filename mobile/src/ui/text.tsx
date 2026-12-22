/** Plus Jakarta Sans everywhere. Android needs one family per weight, so the weight in the style picks the family. */
import React from 'react';
import { StyleSheet } from 'react-native';
import { Text as PaperText } from 'react-native-paper';

export const FONT = { regular: 'PlusJakartaSans_400Regular', medium: 'PlusJakartaSans_500Medium', semi: 'PlusJakartaSans_600SemiBold', bold: 'PlusJakartaSans_700Bold', heavy: 'PlusJakartaSans_800ExtraBold' };
let ready = false;
/** Set once the font files have loaded; until then (or if they fail) the phone's own font is used. */
export const setFontsReady = (v: boolean) => { ready = v; };
export const fontsOk = () => ready;

export function familyFor(weight?: string | number): string {
  const w = weight === 'bold' ? 700 : Number(weight) || 400;
  return w >= 800 ? FONT.heavy : w >= 700 ? FONT.bold : w >= 600 ? FONT.semi : w >= 500 ? FONT.medium : FONT.regular;
}

export const Text = React.forwardRef<any, any>(({ style, variant, children, ...r }, ref) => {
  const s: any = StyleSheet.flatten(style) ?? {};
  if (!ready || s.fontFamily) return <PaperText ref={ref as any} variant={variant} style={style} {...r}>{children}</PaperText>;
  const fromVariant = typeof variant === 'string' && /^(title|label)/.test(variant) ? 600 : typeof variant === 'string' && /^(headline|display)/.test(variant) ? 700 : undefined;
  const { fontWeight, ...rest } = s;
  return <PaperText ref={ref as any} variant={variant} style={[rest, { fontFamily: familyFor(fontWeight ?? fromVariant) }]} {...r}>{children}</PaperText>;
}) as unknown as typeof PaperText;
