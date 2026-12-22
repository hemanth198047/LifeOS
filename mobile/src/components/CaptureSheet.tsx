/** Quick capture: a sheet that sits on top of the keyboard. It keeps its own text, so typing is never a step behind. */
import React, { useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, HelperText, Portal, Text, TextInput } from '../ui/paper';
import { useTokens } from '../ui/kit';
import { useKeyboardPad } from '../ui/keyboard';
import { MicButton } from '../alive/Composer';
import { useApp } from '../app';
import { parseCapture, today } from '../core/util';

function Sheet({ onClose, onSaved, voice }: { onClose: () => void; onSaved: (message: string) => void; voice?: boolean }) {
  const { store } = useApp(); const k = useTokens(); const pad = useKeyboardPad(); const inset = useSafeAreaInsets();
  const [text, setText] = useState(''); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false); const saving = useRef(false);
  useEffect(() => { const s = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; }); return () => s.remove(); }, [onClose]);
  const save = async (to: 'task' | 'inbox') => {
    if (saving.current) return; if (!text.trim()) { setErr('Type or say something first.'); return; }
    saving.current = true; setBusy(true); setErr(null);
    try {
      if (to === 'inbox') { await store.create('inbox_items', { kind: 'task', raw_text: text.trim(), status: 'pending', source: 'mobile' }); onSaved('Saved to your inbox'); }
      else {
        const p = parseCapture(text); await store.create('tasks', { title: p.title, status: 'todo', priority: p.priority, due_date: p.due_date });
        onSaved(p.due_date ? `Task added for ${p.due_date === today() ? 'today' : p.due_date}` : 'Task added. You will find it under Tasks.');
      }
      onClose();
    } catch (e: any) { setErr(e?.message ?? 'Could not save. Please try again.'); saving.current = false; setBusy(false); }
  };
  return (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close capture" onPress={onClose} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
      <View style={{ backgroundColor: k.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: 12 + (pad || inset.bottom), gap: 8 }}>
        <Text accessibilityRole="header" style={[k.heading, { fontSize: 20, color: k.ink }]}>Capture</Text>
        <TextInput autoFocus={!voice} label="What's on your mind?" value={text} onChangeText={(t) => { setText(t); setErr(null); }} multiline style={{ maxHeight: 130 }} />
        {err ? <HelperText type="error" visible>{err}</HelperText> : <Text variant="bodySmall" style={{ color: k.muted }}>Try “Call mum tomorrow p2”.</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MicButton autoStart={voice} onText={(t) => setText((v) => (v ? v + ' ' : '') + t)} />
          <View style={{ flex: 1 }} />
          <Button compact disabled={busy} onPress={() => save('inbox')}>To inbox</Button>
          <Button mode="contained" loading={busy} disabled={busy} onPress={() => save('task')}>Add task</Button>
        </View>
      </View>
    </View>
  );
}

export function CaptureSheet({ visible, onClose, onSaved, voice }: { visible: boolean; onClose: () => void; onSaved: (message: string) => void; voice?: boolean }) {
  return visible ? <Portal><Sheet onClose={onClose} onSaved={onSaved} voice={voice} /></Portal> : null;
}
