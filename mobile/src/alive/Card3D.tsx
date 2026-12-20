import React from 'react';
import { Card, useTheme } from 'react-native-paper';

/** Raised card with a coloured top edge in the theme's accent. Same API as Paper's Card (Content, Title, Actions, Cover are re-exported). Flat in Minimalist and focus mode. */
function Card3DBase(props: any) {
  const t: any = useTheme(); const flat = !!t.colors.flat;
  const C: any = Card; return <C elevation={flat ? 1 : 3} {...props} style={[flat ? null : { borderTopWidth: 4, borderTopColor: t.colors.tertiary, borderRadius: t.roundness * 4 }, props.style]} />;
}
export const Card3D: any = Object.assign(Card3DBase, { Content: Card.Content, Title: Card.Title, Actions: Card.Actions, Cover: Card.Cover });
