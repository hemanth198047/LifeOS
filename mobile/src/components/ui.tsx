import React, { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Button, Chip, Text, useTheme } from '../ui/paper';
import { Card3D as Card } from '../alive/Card3D';
import { ymd } from '../core/util';
import { EmptyState } from '../ui/kit';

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
export function Empty({ text, emoji = '✨', actionLabel, onAction }: { text: string; emoji?: string; actionLabel?: string; onAction?: () => void }) { return <EmptyState emoji={emoji} title={text} actionLabel={actionLabel} onAction={onAction} />; }
export const pri = ['', 'Low', 'Medium', 'High', 'Urgent'];

/** Scrollable chip tabs; renders only the active panel. */
export function Tabbed({ tabs, initial }: { tabs: { key: string; label: string; render: () => React.ReactNode }[]; initial?: string }) {
  const [cur, setCur] = useState(initial ?? tabs[0].key); const t = tabs.find((x) => x.key === cur) ?? tabs[0];
  return (<View>
    <ScrollView horizontal style={{ flexGrow: 0 }} showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, padding: 12 }}>{tabs.map((x) => <Chip key={x.key} selected={x.key === cur} onPress={() => setCur(x.key)}>{x.label}</Chip>)}</ScrollView>
    <View key={t.key}>{t.render()}</View></View>);
}
export function Stat({ children }: { children: React.ReactNode }) { return <Card style={{ marginHorizontal: 12, marginVertical: 6 }}><Card.Content>{children}</Card.Content></Card>; }
export function Chips({ items }: { items: { key: string; label: string }[] }) { return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 12, paddingVertical: 6 }}>{items.map((i) => <Chip key={i.key}>{i.label}</Chip>)}</View>; }
