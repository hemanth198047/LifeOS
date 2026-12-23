import React from 'react';
import { View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import { Chip, Text, useTheme } from '../../../ui/paper';
import { money } from '../../../components/forms';
import { pickFile, shareServerFile } from '../../../platform/files';
import type { useOnline } from '../../../online';

export type Entry = { id: string; txnDate: string; type: 'income' | 'expense' | 'transfer'; amount: number; currency: string; category: string; note?: string | null; accountId?: string | null; toAccountId?: string | null; documentId?: string | null };
export const IN = '#16a34a', OUT = '#dc2626';
export const nice = (s: string) => s.replace(/_/g, ' ');

export function ChipRow({ items, value, onChange }: { items: { value: string; label: string }[]; value: string | null | undefined; onChange: (v: string) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 }}>{items.map((i) => <Chip key={i.value} selected={i.value === value} showSelectedCheck mode={i.value === value ? 'flat' : 'outlined'} onPress={() => onChange(i.value)}>{i.label}</Chip>)}</View>;
}

/** Label, amount and a proportional bar. */
export function Bar({ label, value, max, color, right }: { label: string; value: number; max: number; color?: string; right?: string }) {
  const th = useTheme();
  return (<View style={{ marginVertical: 5 }}>
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}><Text style={{ flex: 1 }}>{label}</Text><Text>{right ?? money(value)}</Text></View>
    <View style={{ height: 8, borderRadius: 4, backgroundColor: th.colors.surfaceVariant, marginTop: 3, overflow: 'hidden' }}><View style={{ height: 8, width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%`, backgroundColor: color ?? th.colors.primary }} /></View>
  </View>);
}

/** Money in (green) and out (red) for each month. */
export function CashFlowChart({ rows }: { rows: { month: string; income: number | null; expense: number | null }[] }) {
  const th = useTheme(); const max = Math.max(1, ...rows.map((r) => Math.max(Number(r.income ?? 0), Number(r.expense ?? 0))));
  const W = 320, H = 130, step = W / Math.max(rows.length, 1);
  return (<Svg width="100%" height={150} viewBox={`0 0 ${W} 150`} accessibilityLabel={rows.map((r) => `${r.month}: in ${money(r.income)}, out ${money(r.expense)}`).join('; ')}>
    {rows.map((r, i) => { const a = (Number(r.income ?? 0) / max) * H, b = (Number(r.expense ?? 0) / max) * H, x = i * step + step / 2;
      return <React.Fragment key={r.month}><Rect x={x - 14} y={H - a} width={12} height={a} rx={3} fill={IN} /><Rect x={x + 2} y={H - b} width={12} height={b} rx={3} fill={OUT} />
        <SvgText x={x} y={146} fontSize={11} textAnchor="middle" fill={th.colors.onSurfaceVariant}>{new Date(r.month + '-15').toLocaleString(undefined, { month: 'short' })}</SvgText></React.Fragment>; })}
  </Svg>);
}

type Online = ReturnType<typeof useOnline>;
/** Pick a photo or PDF and store it as an encrypted document. Returns the document id, or null if cancelled. */
export async function attachFile(o: Online, title: string): Promise<string | null> {
  const f = await pickFile(['image/*', 'application/pdf']); if (!f) return null;
  const doc = await o.send<any>('POST', '/documents', { title, category: 'receipt' });
  try { await o.session.upload(`${o.base}/documents/${doc.id}/files`, f.uri, f.name, f.mime); } catch (e) { await o.send('DELETE', `/documents/${doc.id}`).catch(() => {}); throw e; }
  return doc.id;
}
export async function openAttachment(o: Online, documentId: string) {
  const docs = await o.get<any[]>('/documents?limit=2000&archived=true'); const file = docs.find((d) => d.id === documentId)?.files?.[0];
  if (!file) throw new Error('The attached file is no longer in Documents.');
  await shareServerFile(o.session, `${o.base}/documents/files/${file.id}`, file.originalName);
}
