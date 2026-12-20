import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { Banner, Button, Chip, Dialog, Menu, Portal, SegmentedButtons, Text, TextInput } from 'react-native-paper';
import { Card3D as Card } from './Card3D';
import { ScrollView } from 'react-native';
import { useOnline } from '../online';

type Check = { expression: string; claimed: string; correct: boolean; exact: string };
type Explain = { ok: boolean; level: string; text?: string; error?: string; provider?: string; crisis?: boolean; math_checks?: Check[]; math_warning?: string; outline: { what?: string; builds_on?: string[]; leads_to?: string[] } };
type Teach = { ok: boolean; feedback?: string; error?: string; covered_terms: string[]; not_yet_mentioned: string[]; note: string; crisis?: boolean };
const LEVELS = [{ value: 'simple', label: 'Simple' }, { value: 'standard', label: 'Standard' }, { value: 'deep', label: 'Deeper' }, { value: 'exam', label: 'Exam' }];
const REASONS: [string, string][] = [['too_hard', 'That was too hard'], ['need_example', 'I need an example'], ['different_way', 'Explain it another way'], ['too_easy', 'That was too easy']];

/** Explain a topic at a chosen level, re-teach on "I did not understand", then teach it back. Same server endpoints as web. */
export function ExplainDialog({ nodeId, title, onClose }: { nodeId: string; title: string; onClose: () => void }) {
  const o = useOnline(); const [tab, setTab] = useState('explain'); const [level, setLevel] = useState('standard'); const [res, setRes] = useState<Explain | null>(null); const [mine, setMine] = useState(''); const [tb, setTb] = useState<Teach | null>(null);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<string | null>(null); const [menu, setMenu] = useState(false);
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => { setBusy(true); try { return await fn(); } catch (e: any) { setMsg(e?.message ?? 'Something went wrong'); } finally { setBusy(false); } };
  const explain = async (reason?: string) => { const d = await run(() => o.send<Explain>('POST', '/explain', { nodeId, level: reason === 'too_hard' || reason === 'too_easy' ? (res?.level ?? level) : level, notUnderstood: reason, previous: reason ? res?.text : undefined })); if (d) { setRes(d); setLevel(d.level); } };
  const teach = async () => { const d = await run(() => o.send<Teach>('POST', '/teachback', { nodeId, text: mine })); if (d) setTb(d); };
  const save = async (kind: string) => { const r = await run(() => o.send('POST', '/me/materials', { nodeId, kind, title: kind === 'explanation' ? `${title} (${res?.level})` : `${title}: my explanation`, body: kind === 'explanation' ? res?.text : `${mine}\n\n---\n${tb?.feedback ?? ''}`, level: res?.level })); if (r) setMsg('Saved to your materials'); };
  return (
    <Portal><Dialog visible onDismiss={onClose} style={{ maxHeight: '88%' }}>
      <Dialog.Title>Explain: {title}</Dialog.Title>
      <Dialog.ScrollArea><ScrollView contentContainerStyle={{ padding: 8, gap: 10 }} keyboardShouldPersistTaps="handled">
        <Banner visible={!!msg} actions={[{ label: 'OK', onPress: () => setMsg(null) }]}>{msg}</Banner>
        <SegmentedButtons value={tab} onValueChange={setTab} buttons={[{ value: 'explain', label: 'Explain it to me' }, { value: 'teach', label: "I'll explain it" }]} />
        {tab === 'explain' ? <>
          <SegmentedButtons value={level} onValueChange={setLevel} buttons={LEVELS} density="small" />
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Button mode="contained" loading={busy} disabled={busy} onPress={() => explain()}>{res ? 'Explain again' : 'Explain'}</Button>
            {res?.text && <Menu visible={menu} onDismiss={() => setMenu(false)} anchor={<Button mode="outlined" onPress={() => setMenu(true)}>I didn't understand</Button>}>{REASONS.map(([k, l]) => <Menu.Item key={k} title={l} onPress={() => { setMenu(false); explain(k); }} />)}</Menu>}
          </View>
          {res && !res.ok && <Card><Card.Content style={{ gap: 4 }}><Text variant="titleSmall">AI explanation not available</Text><Text>{res.error} Here is what the syllabus says in the meantime:</Text>
            {res.outline.what ? <Text>• {res.outline.what}</Text> : null}{(res.outline.builds_on ?? []).length > 0 && <Text>• Builds on: {res.outline.builds_on!.join(', ')}</Text>}{(res.outline.leads_to ?? []).length > 0 && <Text>• Leads to: {res.outline.leads_to!.join(', ')}</Text>}</Card.Content></Card>}
          {res?.text && <View style={{ gap: 8 }} accessibilityLiveRegion="polite">
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Chip compact>{LEVELS.find((l) => l.value === res.level)?.label}</Chip>{res.provider ? <Text variant="bodySmall">via {res.provider}</Text> : null}</View>
            <Text selectable>{res.text}</Text>
            {res.math_warning ? <Card><Card.Content><Text variant="titleSmall">Check the maths</Text><Text>{res.math_warning}</Text>{res.math_checks!.filter((c) => !c.correct).map((c) => <Text key={c.expression}>• {c.expression} is {c.exact}, not {c.claimed}</Text>)}</Card.Content></Card>
              : (res.math_checks ?? []).length > 0 ? <Text variant="bodySmall">{res.math_checks!.length} calculation(s) in this explanation were re-checked exactly and are correct.</Text> : null}
            {!res.crisis && <View style={{ flexDirection: 'row', gap: 8 }}><Button compact mode="outlined" icon="content-save-outline" onPress={() => save('explanation')}>Save</Button>
              <Button compact icon="share-variant" onPress={() => Share.share({ title, message: `# ${title}\n\n${res.text}\n` })}>Share</Button></View>}
          </View>}
        </> : <>
          <Text variant="bodySmall">Explain {title} in your own words, as if to a friend. You get feedback on what worked and one thing to think about. No score.</Text>
          <TextInput mode="outlined" label="Your explanation" multiline numberOfLines={6} maxLength={4000} value={mine} onChangeText={setMine} />
          <Button mode="contained" loading={busy} disabled={busy || mine.trim().length < 20} onPress={teach}>Get feedback</Button>
          {tb && <View style={{ gap: 6 }} accessibilityLiveRegion="polite">
            {tb.feedback ? <Card><Card.Content><Text variant="titleSmall">Feedback</Text><Text>{tb.feedback}</Text></Card.Content></Card> : <Card><Card.Content><Text>{tb.error}</Text></Card.Content></Card>}
            {!tb.crisis && <><Text>Key ideas you used: {tb.covered_terms.length ? tb.covered_terms.join(', ') : 'none yet'}</Text><Text>Not mentioned yet: {tb.not_yet_mentioned.length ? tb.not_yet_mentioned.join(', ') : 'nothing'}</Text><Text variant="bodySmall">{tb.note}</Text>
              <Button compact mode="outlined" icon="content-save-outline" onPress={() => save('teachback')}>Save</Button></>}
          </View>}
        </>}
      </ScrollView></Dialog.ScrollArea>
      <Dialog.Actions><Button onPress={onClose}>Close</Button></Dialog.Actions>
    </Dialog></Portal>
  );
}
