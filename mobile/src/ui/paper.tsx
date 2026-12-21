/** Drop-in for 'react-native-paper': the same components, with List rows, Chips, Buttons and TextInputs restyled once so every screen matches the new look. */
import React from 'react';
import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as P from 'react-native-paper';
import { useTokens } from './kit';

export { Appbar, Badge, Banner, Card, Checkbox, Dialog, Divider, FAB, HelperText, IconButton, Menu, Portal, ProgressBar, RadioButton, Searchbar, SegmentedButtons, Snackbar, Surface, Switch, Text, useTheme } from 'react-native-paper';

const call = (x: any, a: any) => (typeof x === 'function' ? x(a) : x);

function Item(props: any) {
  const { title, description, left, right, onPress, onLongPress, titleStyle, descriptionStyle, style, disabled, titleNumberOfLines = 2, descriptionNumberOfLines = 3, accessibilityLabel, testID } = props; const k = useTokens();
  const l: any = left ? left({ color: k.primary, style: { margin: 0 } }) : null; const r: any = right ? right({ color: k.muted, style: { margin: 0 } }) : null;
  const iconTile = l && l.type === P.List.Icon ? <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: k.soft(0.16), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={l.props.icon} size={22} color={l.props.color ?? k.primary} /></View> : l;
  const t = call(title, { selectable: false, color: k.ink, fontSize: 15 }); const d = call(description, { selectable: false, color: k.muted, fontSize: 12.5 });
  const body = (<>
    {iconTile ? <View style={{ marginRight: 12 }}>{iconTile}</View> : null}
    <View style={{ flex: 1 }}>
      {typeof t === 'string' ? <P.Text numberOfLines={titleNumberOfLines} style={[{ fontWeight: '700', fontSize: 15, color: k.ink }, titleStyle]}>{t}</P.Text> : t}
      {d ? typeof d === 'string' ? <P.Text numberOfLines={descriptionNumberOfLines} style={[{ fontSize: 12.5, color: k.muted, marginTop: 1 }, descriptionStyle]}>{d}</P.Text> : d : null}
    </View>
    {r ? <View style={{ marginLeft: 8 }}>{r}</View> : null}
  </>);
  const box = [{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, marginVertical: 5, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, shadowColor: k.primary, shadowOpacity: k.dark ? 0 : 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: k.flat ? 0 : 1, opacity: disabled ? 0.55 : 1 }, style] as any;
  return onPress || onLongPress ? <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID={testID} disabled={disabled} onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [...box, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}>{body}</Pressable> : <View accessibilityLabel={accessibilityLabel} testID={testID} style={box}>{body}</View>;
}
function Subheader({ children, style }: any) { const k = useTokens(); return <P.Text accessibilityRole="header" style={[{ fontWeight: '800', fontSize: 15, color: k.ink, marginHorizontal: 18, marginTop: 16, marginBottom: 2 }, style]}>{children}</P.Text>; }
export const List = Object.assign({}, P.List, { Item, Subheader }) as unknown as typeof P.List;

function ChipImpl(props: any) {
  const k = useTokens(); const { style, selected, ...r } = props;
  return <P.Chip selected={selected} selectedColor={selected ? k.primary : undefined} style={[{ borderRadius: 16, borderWidth: selected ? 1.5 : 1, borderColor: selected ? k.primary : k.line, backgroundColor: selected ? k.soft(0.18) : k.card }, style]} {...r} />;
}
function ButtonImpl(props: any) {
  const { style, labelStyle, contentStyle, ...r } = props;
  return <P.Button style={[{ borderRadius: 18 }, style]} labelStyle={[{ fontWeight: '800' }, labelStyle]} contentStyle={[{ paddingVertical: 3 }, contentStyle]} {...r} />;
}
const Input: any = React.forwardRef<any, any>((props, ref) => {
  const k = useTokens(); const { mode, style, outlineStyle, ...r } = props; const m = mode ?? 'outlined';
  return <P.TextInput ref={ref} mode={m} outlineStyle={[{ borderRadius: 16 }, outlineStyle]} style={[m === 'outlined' ? { backgroundColor: k.card } : null, style]} {...r} />;
});
export const TextInput = Object.assign(Input, { Icon: P.TextInput.Icon, Affix: P.TextInput.Affix }) as unknown as typeof P.TextInput;
export const Chip = ChipImpl as unknown as typeof P.Chip;
export const Button = ButtonImpl as unknown as typeof P.Button;
