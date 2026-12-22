import React, { useRef } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Text } from '../ui/paper';
import { useTokens } from '../ui/kit';
import { useListener } from './listen';

/**
 * Rounded message box with a microphone (speak → text appears in the box, you check it and send) and a send button.
 * The microphone only listens while it is pressed on and shows a red "Listening" state; nothing is sent until you press send.
 * Where speech input is missing (Expo Go) the mic explains that the keyboard's own microphone key does the same.
 */
export function Composer({ value, onChange, onSend, placeholder, busy, autoFocus }: { value: string; onChange: (t: string) => void; onSend: () => void; placeholder: string; busy?: boolean; autoFocus?: boolean }) {
  const k = useTokens(); const ref = useRef<any>(null);
  const valueRef = useRef(value); valueRef.current = value;
  const L = useListener((t) => { const v = valueRef.current; onChange(v ? `${v.trimEnd()} ${t}` : t); });
  const can = !!value.trim() && !busy;
  return (
    <View style={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 6, gap: 6 }}>
      {L.listening || L.error ? <Text accessibilityLiveRegion="polite" style={{ color: L.error ? k.muted : '#dc2626', fontWeight: '700', fontSize: 12.5, marginLeft: 6 }}>{L.error ? L.error : `🎙️ Listening… ${L.interim || 'speak now'}`}</Text> : null}
      <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: k.card, borderRadius: 28, borderWidth: 1.5, borderColor: L.listening ? '#dc2626' : k.line, paddingLeft: 16, paddingRight: 6, minHeight: 52 }}>
        <TextInput ref={ref} autoFocus={autoFocus} value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={k.muted} multiline maxLength={2000} accessibilityLabel={placeholder}
          style={{ flex: 1, maxHeight: 120, paddingVertical: Platform.OS === 'ios' ? 12 : 8, fontSize: 15.5, color: k.ink, textAlignVertical: 'center' }} />
        <Pressable accessibilityRole="button" accessibilityLabel={L.listening ? 'Stop listening' : 'Speak your message'} onPress={() => (L.listening ? L.stop() : L.start())}
          style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: L.listening ? '#dc2626' : k.tint(k.primary, 0.14) }}>
          <MaterialCommunityIcons name={L.listening ? 'stop' : 'microphone'} size={22} color={L.listening ? '#fff' : k.primary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Send" disabled={!can} onPress={onSend}
          style={{ width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: can ? k.primary : k.tint(k.primary, 0.25) }}>
          <MaterialCommunityIcons name="send" size={19} color="#fff" />
        </Pressable>
      </Pressable>
    </View>
  );
}

/** Small microphone button for any text field: appends what you say to the text (you can still edit it before saving or sending). */
export function MicButton({ onText, label = 'Speak instead of typing', autoStart }: { onText: (t: string) => void; label?: string; autoStart?: boolean }) {
  const k = useTokens(); const L = useListener(onText);
  React.useEffect(() => { if (autoStart) L.start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View style={{ alignItems: 'flex-start' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={L.listening ? 'Stop listening' : label} onPress={() => (L.listening ? L.stop() : L.start())}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 12, borderRadius: 20, backgroundColor: L.listening ? '#dc2626' : k.tint(k.primary, 0.14), marginVertical: 4 }}>
        <MaterialCommunityIcons name={L.listening ? 'stop' : 'microphone'} size={18} color={L.listening ? '#fff' : k.primary} />
        <Text style={{ fontWeight: '700', fontSize: 12.5, color: L.listening ? '#fff' : k.primary }}>{L.listening ? `Listening… ${L.interim}` : 'Speak'}</Text>
      </Pressable>
      {L.error ? <Text style={{ color: k.muted, fontSize: 12 }}>{L.error}</Text> : null}
    </View>
  );
}
