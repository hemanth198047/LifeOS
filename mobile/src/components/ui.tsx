import React, { useState } from 'react';
import { Platform, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Text, useTheme } from 'react-native-paper';
import { ymd } from '../core/util';

/** Date field with a native picker and a clear button. Value is YYYY-MM-DD or null. */
export function DateField({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (v: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 }}>
      <Button mode="outlined" icon="calendar" onPress={() => setOpen(true)} style={{ flex: 1 }}>{label}: {value ?? 'none'}</Button>
      {value ? <Button compact onPress={() => onChange(null)}>Clear</Button> : null}
      {open && <DateTimePicker value={value ? new Date(value + 'T12:00:00') : new Date()} mode="date" onChange={(e, d) => { setOpen(Platform.OS === 'ios'); if (e.type !== 'dismissed' && d) onChange(ymd(d)); if (e.type === 'dismissed') setOpen(false); }} />}
    </View>
  );
}
export function TimeField({ label, value, onChange }: { label: string; value: string | null | undefined; onChange: (v: string | null) => void }) {
  const [open, setOpen] = useState(false); const hm = value ? value.slice(0, 5) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 4 }}>
      <Button mode="outlined" icon="clock-outline" onPress={() => setOpen(true)} style={{ flex: 1 }}>{label}: {hm ?? 'none'}</Button>
      {value ? <Button compact onPress={() => onChange(null)}>Clear</Button> : null}
      {open && <DateTimePicker value={hm ? new Date(`2000-01-01T${hm}:00`) : new Date()} mode="time" is24Hour onChange={(e, d) => { setOpen(Platform.OS === 'ios'); if (e.type !== 'dismissed' && d) onChange(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`); if (e.type === 'dismissed') setOpen(false); }} />}
    </View>
  );
}
export function Empty({ text }: { text: string }) { const t = useTheme(); return <Text style={{ textAlign: 'center', margin: 32, color: t.colors.onSurfaceVariant }}>{text}</Text>; }
export const pri = ['', 'Low', 'Medium', 'High', 'Urgent'];
