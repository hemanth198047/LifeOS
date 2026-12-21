import React from 'react';
import { Pressable, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Appbar, Button, Text, useTheme } from 'react-native-paper';
import { mix } from '../experience';

/** Colours derived from the chosen theme, so every redesigned screen follows the theme picker and dark mode. */
export function useTokens() {
  const t: any = useTheme(); const dark = !!t.dark; const p: string = t.colors.primary; const a: string = t.colors.secondary ?? p;
  const base = dark ? '#1B1C2B' : '#FFFFFF';
  return {
    dark, primary: p, accent: a, ink: dark ? '#F1F2FA' : '#2b2350', muted: dark ? '#A9ADC4' : '#6b7280',
    card: dark ? '#222338' : '#FFFFFF', line: dark ? 'rgba(255,255,255,0.10)' : mix('#FFFFFF', p, 0.14), soft: (k = 0.12) => mix(base, p, dark ? k * 1.6 : k),
    tint: (hex: string, k = 0.16) => mix(base, hex, dark ? k * 1.8 : k * 1.4), flat: !!t.colors.flat,
  };
}

/** Large bold title with an optional badge (right), back button and actions. Replaces the plain Appbar. */
export function ScreenHeader({ title, badge, onBack, actions, subtitle }: { title: string; badge?: string; onBack?: () => void; actions?: React.ReactNode; subtitle?: string }) {
  const k = useTokens();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {onBack ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack} style={{ padding: 4, marginLeft: -6 }}><MaterialCommunityIcons name="arrow-left" size={26} color={k.ink} /></Pressable> : null}
      <View style={{ flex: 1 }}>
        <Text accessibilityRole="header" style={{ fontSize: 26, fontWeight: '800', color: k.ink }}>{title}</Text>
        {subtitle ? <Text variant="bodySmall" style={{ color: k.muted }}>{subtitle}</Text> : null}
      </View>
      {badge ? <View style={{ backgroundColor: k.soft(0.14), borderRadius: 16, paddingHorizontal: 12, paddingVertical: 6 }}><Text style={{ color: k.primary, fontWeight: '800', fontSize: 12.5 }}>{badge}</Text></View> : null}
      {actions}
    </View>
  );
}

/** Drop-in replacement for Appbar.Header: transparent, bold title, no shadow, so the soft page background shows through. */
export function PageHeader({ children }: { children?: React.ReactNode }) {
  const k = useTokens();
  const kids = React.Children.map(children, (c: any) => (c && c.type === Appbar.Content ? React.cloneElement(c, { titleStyle: { fontWeight: '800', fontSize: 22, color: k.ink }, ...c.props }) : c));
  return <Appbar.Header elevated={false} mode="small" style={{ backgroundColor: 'transparent', elevation: 0, shadowOpacity: 0 }}>{kids}</Appbar.Header>;
}

/** White rounded card with a soft coloured shadow. */
export function Panel({ children, style, tint }: { children: React.ReactNode; style?: any; tint?: string }) {
  const k = useTokens();
  return <View style={[{ backgroundColor: tint ?? k.card, borderRadius: 22, borderWidth: 1, borderColor: k.line, padding: 14, marginHorizontal: 14, marginTop: 12, shadowColor: k.primary, shadowOpacity: k.dark ? 0 : 0.09, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: k.flat ? 0 : 2 }, style]}>{children}</View>;
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const k = useTokens();
  return <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 18, marginTop: 18, marginBottom: 2 }}><Text style={{ fontWeight: '800', fontSize: 16, color: k.ink }}>{children}</Text>{right}</View>;
}

/** Friendly empty state: icon bubble, one line, optional button. */
export function EmptyState({ icon = 'emoticon-happy-outline', emoji, title, text, actionLabel, onAction }: { icon?: string; emoji?: string; title: string; text?: string; actionLabel?: string; onAction?: () => void }) {
  const k = useTokens();
  return (
    <View style={{ alignItems: 'center', margin: 20, padding: 24, borderRadius: 24, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, gap: 8 }}>
      <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: k.soft(0.16), alignItems: 'center', justifyContent: 'center' }}>{emoji ? <Text style={{ fontSize: 32 }}>{emoji}</Text> : <MaterialCommunityIcons name={icon as any} size={32} color={k.primary} />}</View>
      <Text style={{ fontWeight: '800', fontSize: 17, color: k.ink, textAlign: 'center' }}>{title}</Text>
      {text ? <Text style={{ color: k.muted, textAlign: 'center' }}>{text}</Text> : null}
      {actionLabel && onAction ? <Button mode="contained" icon="plus" onPress={onAction} style={{ marginTop: 4 }}>{actionLabel}</Button> : null}
    </View>
  );
}

/** Pill button that floats bottom right, like Capture. */
export function PillFab({ label, icon = 'plus', onPress }: { label: string; icon?: string; onPress: () => void }) {
  const k = useTokens();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => ({ position: 'absolute', right: 16, bottom: 16, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: k.soft(0.28), borderRadius: 26, paddingVertical: 14, paddingHorizontal: 20, elevation: 6, shadowColor: k.primary, shadowOpacity: 0.3, shadowRadius: 10, transform: [{ scale: pressed ? 0.95 : 1 }] })}>
      <MaterialCommunityIcons name={icon as any} size={20} color={k.primary} /><Text style={{ color: k.primary, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}

/** Soft page background used by the redesigned screens. */
export function Soft({ children }: { children: React.ReactNode }) {
  const k = useTokens();
  const colors = k.flat || k.dark ? ['transparent', 'transparent'] : [k.soft(0.1), '#fdf2f8', '#fff8ee'];
  return <LinearGradient colors={colors as any} start={{ x: 0, y: 0 }} end={{ x: 0.6, y: 1 }} style={{ flex: 1 }}>{children}</LinearGradient>;
}
