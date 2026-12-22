import React from 'react';
import { Card, useTheme } from '../ui/paper';

/** Calm card: thin border, soft shadow, no coloured edge. Same API as Paper's Card (Content, Title, Actions, Cover are re-exported). Flat in Minimalist and focus mode. */
function Card3DBase(props: any) {
  const t: any = useTheme(); const flat = !!t.colors.flat;
  const C: any = Card; return <C elevation={1} {...props} style={[flat ? null : { borderWidth: 1, borderColor: t.dark ? 'rgba(255,255,255,0.10)' : '#ECE8FA', borderRadius: 22, backgroundColor: t.dark ? '#222338' : '#FFFFFF', shadowColor: t.colors.primary, shadowOpacity: t.dark ? 0 : 0.09, shadowRadius: 12, shadowOffset: { width: 0, height: 5 } }, props.style]} />;
}
function Title(props: any) { const t: any = useTheme(); return <Card.Title titleVariant="titleMedium" titleStyle={{ fontWeight: '800', color: t.dark ? '#F1F2FA' : '#2b2350' }} subtitleStyle={{ opacity: 0.75 }} rightStyle={{ marginRight: 12 }} {...props} />; }
export const Card3D: any = Object.assign(Card3DBase, { Content: Card.Content, Title, Actions: Card.Actions, Cover: Card.Cover });
