import { useMemo, useRef, useState } from 'react';
import { ActionIcon, Badge, Button, Checkbox, FileButton, Group, Modal, Paper, SegmentedControl, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import listPlugin from '@fullcalendar/list';
import multiMonthPlugin from '@fullcalendar/multimonth';
import interactionPlugin from '@fullcalendar/interaction';
import type { DatesSetArg, EventClickArg, EventDropArg } from '@fullcalendar/core';
import { EventResizeDoneArg } from '@fullcalendar/interaction';
import Holidays from 'date-holidays';
import dayjs from 'dayjs';
import { IconDownload, IconUpload } from '@tabler/icons-react';
import { api, ApiError, download } from '../api';
import { useWorkspaces } from '../workspace';
import { EventModal, type EventDraft } from '../components/EventModal';
import { TaskDrawer } from '../components/TaskDrawer';
import { toInstant } from '../lib/time';
import type { Task } from '../lib/types';

type Occ = { eventId: string; occurrenceDate: string; title: string; allDay: boolean; start: string; end: string; calendarId: string; color: string; recurring: boolean; location?: string; tz?: string };
type Cal = { id: string; name: string; color: string; visible: boolean };
type Block = { id: string; title: string; startAt: string; endAt: string; locked: boolean };

const VIEWS: Record<string, { label: string; view: string }> = {
  day: { label: 'Day', view: 'timeGridDay' }, three: { label: '3 days', view: 'timeGridThree' }, week: { label: 'Week', view: 'timeGridWeek' },
  month: { label: 'Month', view: 'dayGridMonth' }, quarter: { label: 'Quarter', view: 'multiMonthQuarter' }, year: { label: 'Year', view: 'multiMonthYear' }, agenda: { label: 'Agenda', view: 'listMonth' },
};

/** Native calendar on FullCalendar: events (with repeats), time blocks, tasks with due dates and public holidays in one view. */
export function CalendarPage() {
  const { current } = useWorkspaces();
  const qc = useQueryClient();
  const base = `/workspaces/${current?.id}`;
  const ref = useRef<FullCalendar>(null);
  const [view, setView] = useState('week');
  const [range, setRange] = useState<{ from: string; to: string; title: string } | null>(null);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [show, setShow] = useState({ tasks: true, blocks: true, holidays: true });
  const [importing, setImporting] = useState<{ ics: string; total: number; fresh: number; dup: number } | null>(null);

  const cals = useQuery({ queryKey: ['calendars', current?.id], enabled: !!current, queryFn: () => api<Cal[]>(`${base}/calendars`) });
  const prefs = useQuery({ queryKey: ['prefs'], queryFn: () => api<{ country: string | null; timezone: string }>('/me/planning-prefs') });
  const occ = useQuery({ queryKey: ['occurrences', current?.id, range?.from, range?.to], enabled: !!current && !!range,
    queryFn: () => api<Occ[]>(`${base}/calendar/occurrences?from=${encodeURIComponent(range!.from)}&to=${encodeURIComponent(range!.to)}`) });
  const tasks = useQuery({ queryKey: ['tasks', current?.id, 'cal'], enabled: !!current && show.tasks, queryFn: () => api<Task[]>(`${base}/tasks?view=all`) });
  const blocks = useQuery({ queryKey: ['planner-day', current?.id, 'blocks', range?.from, range?.to], enabled: !!current && !!range && show.blocks,
    queryFn: async () => {
      const days: Block[] = []; let d = dayjs(range!.from).startOf('day'); const end = dayjs(range!.to);
      if (end.diff(d, 'day') > 45) return days;                  // block overlay only for short ranges
      for (; d.isBefore(end); d = d.add(1, 'day')) days.push(...((await api<{ blocks: Block[] }>(`${base}/planner/day?date=${d.format('YYYY-MM-DD')}`)).blocks));
      return days;
    } });

  const holidays = useMemo(() => {
    if (!show.holidays || !prefs.data?.country || !range) return [];
    try {
      const hd = new Holidays(prefs.data.country); const out: { id: string; title: string; start: string; allDay: true; display: string; color: string }[] = [];
      for (let y = dayjs(range.from).year(); y <= dayjs(range.to).year(); y++) hd.getHolidays(y).filter((h) => h.type === 'public').forEach((h) => out.push({ id: `h-${h.date}`, title: h.name, start: h.date.slice(0, 10), allDay: true, display: 'background', color: '#fde8e8' }));
      return out;
    } catch { return []; }
  }, [show.holidays, prefs.data?.country, range?.from, range?.to]); // eslint-disable-line react-hooks/exhaustive-deps

  const visible = new Set((cals.data ?? []).filter((c) => c.visible).map((c) => c.id));
  const events = [
    ...(occ.data ?? []).filter((o) => visible.size === 0 || visible.has(o.calendarId)).map((o) => ({
      id: `${o.eventId}|${o.occurrenceDate}`, title: o.title, start: o.start, end: o.end, allDay: o.allDay, backgroundColor: o.color, borderColor: o.color,
      editable: !o.recurring, extendedProps: { kind: 'event', eventId: o.eventId, occurrenceDate: o.occurrenceDate, tz: o.tz } })),
    ...(show.tasks ? (tasks.data ?? []).filter((t) => t.dueDate && t.status !== 'done' && t.status !== 'cancelled').map((t) => ({
      id: `t-${t.id}`, title: `☐ ${t.title}`, start: t.dueTime ? `${t.dueDate}T${t.dueTime.slice(0, 5)}` : t.dueDate!, allDay: !t.dueTime,
      ...(t.dueTime ? { end: dayjs(`${t.dueDate} ${t.dueTime}`).add(t.estimateMinutes ?? 30, 'minute').format('YYYY-MM-DDTHH:mm') } : {}),
      backgroundColor: '#e9ecef', textColor: '#343a40', borderColor: '#ced4da', editable: false, extendedProps: { kind: 'task', taskId: t.id } })) : []),
    ...(show.blocks ? (blocks.data ?? []).map((b) => ({ id: `b-${b.id}`, title: `▣ ${b.title}`, start: b.startAt, end: b.endAt, backgroundColor: '#d0ebff', textColor: '#1864ab', borderColor: '#74c0fc', editable: false, extendedProps: { kind: 'block' } })) : []),
    ...holidays,
  ];

  const onDates = (a: DatesSetArg) => setRange((p) => (p?.from === a.start.toISOString() && p?.to === a.end.toISOString() ? p : { from: a.start.toISOString(), to: a.end.toISOString(), title: a.view.title }));
  const onClick = (a: EventClickArg) => {
    const p = a.event.extendedProps;
    if (p.kind === 'event') setDraft({ id: p.eventId, occurrenceDate: p.occurrenceDate });
    else if (p.kind === 'task') setTaskId(p.taskId);
  };
  // Drag/resize: non-recurring timed or all-day events only (recurring series are edited in the dialog).
  const move = async (a: EventDropArg | EventResizeDoneArg) => {
    const p = a.event.extendedProps; if (p.kind !== 'event') return a.revert();
    try {
      const e = await api(`${base}/events/${p.eventId}`);
      const body: Record<string, unknown> = { ...e, reminders: e.reminders };
      if (a.event.allDay) { body.allDay = true; body.startDate = dayjs(a.event.start!).format('YYYY-MM-DD'); body.endDate = dayjs(a.event.end ?? dayjs(a.event.start!).add(1, 'day')).format('YYYY-MM-DD'); }
      else { body.allDay = false; body.tz = e.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone; body.startAt = new Date(a.event.start!).toISOString(); body.endAt = new Date(a.event.end ?? dayjs(a.event.start!).add(1, 'hour').toDate()).toISOString(); }
      await api(`${base}/events/${p.eventId}`, 'PUT', body);
      qc.invalidateQueries({ queryKey: ['occurrences'] });
    } catch (err) { a.revert(); notifications.show({ color: 'red', message: (err as ApiError).message }); }
  };

  const exportIcs = async () => {
    const text = await download(`${base}/calendar/export.ics`);
    const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); const a = document.createElement('a'); a.href = url; a.download = 'lifeos.ics'; a.click(); URL.revokeObjectURL(url);
  };
  const pickIcs = async (f: File | null) => {
    if (!f) return; const ics = await f.text();
    try { const p = await api<{ total: number; new: number; duplicates: number }>(`${base}/calendar/import/preview`, 'POST', { ics }); setImporting({ ics, total: p.total, fresh: p.new, dup: p.duplicates }); }
    catch (e) { notifications.show({ color: 'red', message: (e as ApiError).message }); }
  };
  const doImport = async () => {
    const r = await api<{ batchId: string; created: number }>(`${base}/calendar/import`, 'POST', { ics: importing!.ics }); setImporting(null);
    qc.invalidateQueries({ queryKey: ['occurrences'] }); qc.invalidateQueries({ queryKey: ['calendars'] });
    const n = notifications.show({ title: `Imported ${r.created} events`, message: <Button size="compact-xs" variant="light" onClick={async () => { await api(`${base}/calendar/import/${r.batchId}/rollback`, 'POST'); qc.invalidateQueries({ queryKey: ['occurrences'] }); notifications.hide(n); }}>Undo import</Button>, autoClose: 10000 });
  };

  return (
    <Stack>
      <Group justify="space-between">
        <Title order={3}>Calendar {range && <Text span c="dimmed" size="md" fw={400}>· {range.title}</Text>}</Title>
        <Group>
          <FileButton onChange={pickIcs} accept=".ics,text/calendar">{(p) => <Button {...p} size="xs" variant="default" leftSection={<IconUpload size={14} />}>Import .ics</Button>}</FileButton>
          <Button size="xs" variant="default" leftSection={<IconDownload size={14} />} onClick={exportIcs}>Export .ics</Button>
          <Button size="xs" onClick={() => setDraft({})}>New event</Button>
        </Group>
      </Group>
      <Group justify="space-between">
        <Group gap="xs">
          <Button size="xs" variant="default" onClick={() => ref.current?.getApi().prev()}>‹</Button>
          <Button size="xs" variant="default" onClick={() => ref.current?.getApi().today()}>Today</Button>
          <Button size="xs" variant="default" onClick={() => ref.current?.getApi().next()}>›</Button>
        </Group>
        <SegmentedControl size="xs" value={view} onChange={(v) => { setView(v); ref.current?.getApi().changeView(VIEWS[v].view); }} data={Object.entries(VIEWS).map(([value, v]) => ({ value, label: v.label }))} />
        <Group gap="md">
          <Checkbox size="xs" label="Tasks" checked={show.tasks} onChange={(e) => setShow({ ...show, tasks: e.currentTarget.checked })} />
          <Checkbox size="xs" label="Time blocks" checked={show.blocks} onChange={(e) => setShow({ ...show, blocks: e.currentTarget.checked })} />
          <Checkbox size="xs" label="Holidays" checked={show.holidays} onChange={(e) => setShow({ ...show, holidays: e.currentTarget.checked })} disabled={!prefs.data?.country} title={prefs.data?.country ? undefined : 'Set your country in Planner settings'} />
        </Group>
      </Group>
      {(cals.data?.length ?? 0) > 0 && <Group gap="xs">{cals.data!.map((c) => (
        <Badge key={c.id} variant={c.visible ? 'filled' : 'outline'} color="gray" style={{ cursor: 'pointer', background: c.visible ? c.color : undefined }} onClick={async () => { await api(`${base}/calendars/${c.id}`, 'PATCH', { name: c.name, visible: !c.visible }); qc.invalidateQueries({ queryKey: ['calendars'] }); qc.invalidateQueries({ queryKey: ['occurrences'] }); }}>{c.name}</Badge>))}</Group>}
      <Paper withBorder p="xs">
        <FullCalendar ref={ref} plugins={[dayGridPlugin, timeGridPlugin, listPlugin, multiMonthPlugin, interactionPlugin]} initialView="timeGridWeek" headerToolbar={false} height="auto" contentHeight={680}
          views={{ timeGridThree: { type: 'timeGrid', duration: { days: 3 } }, multiMonthQuarter: { type: 'multiMonth', duration: { months: 3 }, multiMonthMaxColumns: 3 } }}
          nowIndicator selectable selectMirror editable slotMinTime="05:00:00" slotMaxTime="24:00:00" scrollTime="08:00:00" firstDay={1} weekNumbers
          events={events} datesSet={onDates} eventClick={onClick} eventDrop={move} eventResize={move}
          select={(s) => { setDraft(s.allDay ? { date: s.startStr.slice(0, 10), allDay: true } : { date: dayjs(s.start).format('YYYY-MM-DD'), startTime: dayjs(s.start).format('HH:mm'), endTime: dayjs(s.end).format('HH:mm') }); ref.current?.getApi().unselect(); }}
          dateClick={() => undefined} />
      </Paper>
      <Text size="xs" c="dimmed">Click or drag on the grid to create. Drag/resize moves one-off events; repeating events are edited in their dialog. Shaded days are public holidays for your country.</Text>
      <EventModal draft={draft} onClose={() => setDraft(null)} />
      <TaskDrawer taskId={taskId} onClose={() => setTaskId(null)} />
      <Modal opened={!!importing} onClose={() => setImporting(null)} title="Import calendar file">
        {importing && <Stack><Text>{importing.total} events found: <b>{importing.fresh}</b> new, {importing.dup} already imported (will be skipped).</Text>
          <Group justify="flex-end"><Button variant="default" onClick={() => setImporting(null)}>Cancel</Button><Button onClick={doImport} disabled={importing.fresh === 0}>Import {importing.fresh}</Button></Group></Stack>}
      </Modal>
    </Stack>
  );
}
