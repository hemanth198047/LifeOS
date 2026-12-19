import { useEffect, useState } from 'react';
import { Alert, Button, Group, Modal, MultiSelect, Select, Stack, Switch, TextInput, Textarea } from '@mantine/core';
import { DateInput, TimeInput } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import { api, ApiError } from '../api';
import { useWorkspaces } from '../workspace';
import { REMINDER_OPTIONS, REPEATS, browserTz, fromInstant, toInstant } from '../lib/time';
import { StoryButton } from './StoryPanel';

export type EventDraft = { id?: string; date?: string; startTime?: string; endTime?: string; allDay?: boolean; occurrenceDate?: string };

/** Create/edit an event. Warns (never blocks) about conflicts with other busy events. */
export function EventModal({ draft, onClose }: { draft: EventDraft | null; onClose: () => void }) {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const base = `/workspaces/${current?.id}`;
  const [f, setF] = useState({ title: '', date: '', endDate: '', start: '09:00', end: '10:00', allDay: false, tz: browserTz(), rrule: '', location: '', meetingUrl: '', description: '', busy: true, reminders: [] as string[], calendarId: '' });
  const [recurring, setRecurring] = useState(false);
  const [conflicts, setConflicts] = useState<{ title: string }[]>([]);
  const cals = (qc.getQueryData(['calendars', current?.id]) as { id: string; name: string }[] | undefined) ?? [];

  useEffect(() => {
    if (!draft) return;
    if (draft.id) {
      api(`${base}/events/${draft.id}`).then((e) => {
        const tz = e.tz ?? browserTz();
        const s = e.allDay ? { date: e.startDate, time: '00:00' } : fromInstant(e.startAt, tz);
        const en = e.allDay ? { date: dayjs(e.endDate).subtract(1, 'day').format('YYYY-MM-DD'), time: '00:00' } : fromInstant(e.endAt, tz);
        setF({ title: e.title, date: s.date, endDate: en.date, start: s.time, end: en.time, allDay: e.allDay, tz, rrule: e.rrule ?? '', location: e.location ?? '', meetingUrl: e.meetingUrl ?? '',
          description: e.description ?? '', busy: e.busy, reminders: (e.reminders ?? []).map(String), calendarId: e.calendarId });
        setRecurring(!!e.rrule);
      });
    } else {
      const d = draft.date ?? dayjs().format('YYYY-MM-DD');
      setF((p) => ({ ...p, title: '', date: d, endDate: d, start: draft.startTime ?? '09:00', end: draft.endTime ?? '10:00', allDay: !!draft.allDay, rrule: '', location: '', meetingUrl: '', description: '', busy: true, reminders: ['10'], calendarId: cals[0]?.id ?? '' }));
      setRecurring(false);
    }
    setConflicts([]);
  }, [draft?.id, draft?.date, draft?.startTime]); // eslint-disable-line react-hooks/exhaustive-deps

  // Conflict check for timed, non-recurring-edit cases.
  useEffect(() => {
    if (!draft || f.allDay || !f.date || !f.start || !f.end) return;
    const s = toInstant(f.date, f.start, f.tz), e = toInstant(f.endDate || f.date, f.end, f.tz);
    if (!(e > s)) return;
    const h = setTimeout(() => api<{ title: string }[]>(`${base}/calendar/conflicts?start=${encodeURIComponent(s)}&end=${encodeURIComponent(e)}${draft.id ? `&excludeEventId=${draft.id}` : ''}`).then(setConflicts).catch(() => setConflicts([])), 300);
    return () => clearTimeout(h);
  }, [f.date, f.endDate, f.start, f.end, f.tz, f.allDay]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => { qc.invalidateQueries({ queryKey: ['occurrences'] }); qc.invalidateQueries({ queryKey: ['planner-day'] }); };
  const save = async () => {
    const body: Record<string, unknown> = {
      calendarId: f.calendarId || undefined, title: f.title, description: f.description || undefined, location: f.location || undefined, meetingUrl: f.meetingUrl || undefined,
      allDay: f.allDay, rrule: f.rrule || undefined, busy: f.busy, reminders: f.reminders.map(Number),
    };
    if (f.allDay) { body.startDate = f.date; body.endDate = dayjs(f.endDate || f.date).add(1, 'day').format('YYYY-MM-DD'); }
    else { body.tz = f.tz; body.startAt = toInstant(f.date, f.start, f.tz); body.endAt = toInstant(f.endDate || f.date, f.end, f.tz); }
    try {
      draft?.id ? await api(`${base}/events/${draft.id}`, 'PUT', body) : await api(`${base}/events`, 'POST', body);
      refresh(); onClose();
    } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); }
  };
  const remove = async (onlyThis: boolean) => {
    if (!draft?.id) return;
    try {
      onlyThis && draft.occurrenceDate ? await api(`${base}/events/${draft.id}/cancel-occurrence?date=${draft.occurrenceDate}`, 'POST') : await api(`${base}/events/${draft.id}`, 'DELETE');
      refresh(); onClose();
    } catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); }
  };
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));

  return (
    <Modal opened={!!draft} onClose={onClose} title={draft?.id ? 'Edit event' : 'New event'} size="lg">
      <Stack>
        <TextInput label="Title" data-autofocus required value={f.title} onChange={(e) => set('title', e.currentTarget.value)} />
        <Switch label="All day" checked={f.allDay} onChange={(e) => set('allDay', e.currentTarget.checked)} />
        <Group grow>
          <DateInput label="Start date" valueFormat="YYYY-MM-DD" value={f.date} onChange={(v) => v && set('date', dayjs(v).format('YYYY-MM-DD'))} />
          {!f.allDay && <TimeInput label="Start" value={f.start} onChange={(e) => set('start', e.currentTarget.value)} />}
          <DateInput label="End date" valueFormat="YYYY-MM-DD" value={f.endDate} onChange={(v) => v && set('endDate', dayjs(v).format('YYYY-MM-DD'))} />
          {!f.allDay && <TimeInput label="End" value={f.end} onChange={(e) => set('end', e.currentTarget.value)} />}
        </Group>
        {!f.allDay && <TextInput label="Time zone (IANA)" value={f.tz} onChange={(e) => set('tz', e.currentTarget.value)} description="Repeats keep the same wall-clock time across daylight-saving changes." />}
        {conflicts.length > 0 && <Alert color="orange" title="Conflict">Overlaps with: {conflicts.map((c) => c.title).join(', ')}</Alert>}
        <Select label="Repeat" data={REPEATS} value={f.rrule} onChange={(v) => set('rrule', v ?? '')} allowDeselect={false} />
        <MultiSelect label="Reminders" data={REMINDER_OPTIONS} value={f.reminders} onChange={(v) => set('reminders', v)} />
        <Group grow><TextInput label="Location" value={f.location} onChange={(e) => set('location', e.currentTarget.value)} /><TextInput label="Meeting link" value={f.meetingUrl} onChange={(e) => set('meetingUrl', e.currentTarget.value)} /></Group>
        <Textarea label="Notes" autosize minRows={2} value={f.description} onChange={(e) => set('description', e.currentTarget.value)} />
        <Group justify="space-between">
          <Switch label="Show as busy" checked={f.busy} onChange={(e) => set('busy', e.currentTarget.checked)} />
          <Group>
            {draft?.id && <StoryButton type="event" id={draft.id} />}
            {draft?.id && recurring && draft.occurrenceDate && <Button color="red" variant="light" onClick={() => remove(true)}>Delete this occurrence</Button>}
            {draft?.id && <Button color="red" variant="subtle" onClick={() => remove(false)}>{recurring ? 'Delete series' : 'Delete'}</Button>}
            <Button onClick={save} disabled={!f.title.trim()}>Save</Button>
          </Group>
        </Group>
      </Stack>
    </Modal>
  );
}
