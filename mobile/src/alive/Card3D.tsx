import React from 'react';
import { Card, useTheme } from 'react-native-paper';

/** Calm card: thin border, soft shadow, no coloured edge. Same API as Paper's Card (Content, Title, Actions, Cover are re-exported). Flat in Minimalist and focus mode. */
function Card3DBase(props: any) {
  const t: any = useTheme(); const flat = !!t.colors.flat;
  const C: any = Card; return <C elevation={1} {...props} style={[flat ? null : { borderWidth: 1, borderColor: t.dark ? 'rgba(255,255,255,0.10)' : '#E6E8EF', borderRadius: t.roundness * 3.5 }, props.style]} />;
}
export const Card3D: any = Object.assign(Card3DBase, { Content: Card.Content, Title: Card.Title, Actions: Card.Actions, Cover: Card.Cover });
