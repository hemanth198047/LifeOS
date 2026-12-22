/** Drop-in for 'react-native-paper': the same components, with List rows, Chips, Buttons and TextInputs restyled once so every screen matches the new look. */
import React from 'react';
import { Pressable, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as P from 'react-native-paper';
import { NavigationContext, NavigationRouteContext } from '@react-navigation/native';
import { useTokens } from './kit';
import { useKeyboardPad } from './keyboard';
import { echoProp, echoStart, echoType } from '../core/echo';
import { FONT, Text } from './text';

export { Text };

/**
 * Pop-ups are drawn outside the navigator, where screens' hooks (useGet, useNavigation) throw and close the app.
 * This Portal carries the current screen's navigation into them. Always use it instead of Paper's Portal.
 */
export function Portal({ children }: { children: React.ReactNode }) {
  const nav = React.useContext(NavigationContext); const route = React.useContext(NavigationRouteContext);
  return <P.Portal><NavigationContext.Provider value={nav}><NavigationRouteContext.Provider value={route}>{children}</NavigationRouteContext.Provider></NavigationContext.Provider></P.Portal>;
}
Portal.Host = P.Portal.Host;

export { Appbar, Badge, Banner, Checkbox, Divider, FAB, HelperText, IconButton, Menu, ProgressBar, RadioButton, Searchbar, SegmentedButtons, Snackbar, Surface, Switch, useTheme } from 'react-native-paper';

/** Paper keeps card buttons on one line, which pushes them off the screen when there are several. Let them wrap. */
function CardActionsImpl({ style, ...r }: any) { return <P.Card.Actions {...r} style={[{ flexWrap: 'wrap', rowGap: 8 }, style]} />; }
CardActionsImpl.displayName = 'Card.Actions';
function CardImpl(props: any) { const C: any = P.Card; return <C {...props} />; }
export const Card = Object.assign(CardImpl, { Content: P.Card.Content, Actions: CardActionsImpl, Cover: P.Card.Cover, Title: P.Card.Title }) as unknown as typeof P.Card;

const call = (x: any, a: any) => (typeof x === 'function' ? x(a) : x);

function Item(props: any) {
  const { title, description, left, right, onPress, onLongPress, titleStyle, descriptionStyle, style, disabled, titleNumberOfLines = 2, descriptionNumberOfLines = 3, accessibilityLabel, testID } = props; const k = useTokens();
  const l: any = left ? left({ color: k.primary, style: { margin: 0 } }) : null; const r: any = right ? right({ color: k.muted, style: { margin: 0 } }) : null;
  const iconTile = l && l.type === P.List.Icon ? <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: k.soft(0.16), alignItems: 'center', justifyContent: 'center' }}><MaterialCommunityIcons name={l.props.icon} size={22} color={l.props.color ?? k.primary} /></View> : l;
  const t = call(title, { selectable: false, color: k.ink, fontSize: 15 }); const d = call(description, { selectable: false, color: k.muted, fontSize: 12.5 });
  const body = (<>
    {iconTile ? <View style={{ marginRight: 12 }}>{iconTile}</View> : null}
    <View style={{ flex: 1 }}>
      {typeof t === 'string' ? <Text numberOfLines={titleNumberOfLines} style={[{ fontWeight: '700', fontSize: 15, color: k.ink }, titleStyle]}>{t}</Text> : t}
      {d ? typeof d === 'string' ? <Text numberOfLines={descriptionNumberOfLines} style={[{ fontSize: 12.5, color: k.muted, marginTop: 1 }, descriptionStyle]}>{d}</Text> : d : null}
    </View>
    {r ? <View style={{ marginLeft: 8 }}>{r}</View> : null}
  </>);
  const box = [{ flexDirection: 'row', alignItems: 'center', marginHorizontal: 14, marginVertical: 5, paddingVertical: 11, paddingHorizontal: 12, borderRadius: 18, backgroundColor: k.card, borderWidth: 1, borderColor: k.line, shadowColor: k.primary, shadowOpacity: k.dark ? 0 : 0.06, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: k.flat ? 0 : 1, opacity: disabled ? 0.55 : 1 }, style] as any;
  return onPress || onLongPress ? <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} testID={testID} disabled={disabled} onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [...box, { transform: [{ scale: pressed ? 0.985 : 1 }] }]}>{body}</Pressable> : <View accessibilityLabel={accessibilityLabel} testID={testID} style={box}>{body}</View>;
}
function Subheader({ children, style }: any) { const k = useTokens(); return <Text accessibilityRole="header" style={[{ fontWeight: '800', fontSize: 15, color: k.ink, marginHorizontal: 18, marginTop: 16, marginBottom: 2 }, style]}>{children}</Text>; }
export const List = Object.assign({}, P.List, { Item, Subheader }) as unknown as typeof P.List;

function ChipImpl(props: any) {
  const k = useTokens(); const { style, selected, ...r } = props;
  return <P.Chip selected={selected} selectedColor={selected ? k.primary : undefined} style={[{ borderRadius: 16, borderWidth: selected ? 1.5 : 1, borderColor: selected ? k.primary : k.line, backgroundColor: selected ? k.soft(0.18) : k.card }, style]} {...r} />;
}
function ButtonImpl(props: any) {
  const { style, labelStyle, contentStyle, ...r } = props;
  return <P.Button style={[{ borderRadius: 18 }, style]} labelStyle={[{ fontFamily: FONT.bold }, labelStyle]} contentStyle={[{ paddingVertical: 3 }, contentStyle]} {...r} />;
}
const Input: any = React.forwardRef<any, any>((props, ref) => {
  const k = useTokens(); const { mode, style, outlineStyle, value, onChangeText, ...r } = props; const m = mode ?? 'outlined';
  // Show typed text at once and ignore late echoes from the parent: stops letters repeating inside dialogs.
  const box = React.useRef(echoStart(value ?? '')); const [, redraw] = React.useReducer((x: number) => x + 1, 0);
  if (value !== undefined) box.current = echoProp(box.current, value);
  const change = (t: string) => { box.current = echoType(box.current, t); redraw(); onChangeText?.(t); };
  return <P.TextInput ref={ref} mode={m} outlineStyle={[{ borderRadius: 16 }, outlineStyle]} style={[m === 'outlined' ? { backgroundColor: k.card } : null, style]} {...r} {...(value === undefined ? { onChangeText } : { value: box.current.shown, onChangeText: change })} />;
});
export const TextInput = Object.assign(Input, { Icon: P.TextInput.Icon, Affix: P.TextInput.Affix }) as unknown as typeof P.TextInput;
export const Chip = ChipImpl as unknown as typeof P.Chip;
export const Button = ButtonImpl as unknown as typeof P.Button;

/** Paper's dialog, moved up while the keyboard is open so its boxes and buttons stay visible. */
function DialogImpl({ style, ...r }: any) { const pad = useKeyboardPad(); return <P.Dialog style={[pad ? { marginBottom: pad } : null, style]} {...r} />; }
export const Dialog = Object.assign(DialogImpl, { Actions: P.Dialog.Actions, Content: P.Dialog.Content, Title: P.Dialog.Title, ScrollArea: P.Dialog.ScrollArea, Icon: P.Dialog.Icon }) as unknown as typeof P.Dialog;
