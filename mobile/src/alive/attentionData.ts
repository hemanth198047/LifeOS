/** Loads what "Needs attention" is made from: tasks offline, bills, documents and family dates from the server. */
import { useApp, useLive } from '../app';
import { col } from '../core/store';
import { today } from '../core/util';
import { useGet } from '../online';
import { routeAllowed, useExperience } from '../experience';
import { buildAttention } from '../core/attention';

export function useAttention() {
  const { mode } = useExperience(); useApp(); const t = today(); const can = (r: string) => routeAllowed(mode, r);
  const local = useLive(async (s) => ({ tasks: await s.list('tasks', { where: `${col('status')} in ('todo','in_progress','waiting') and ${col('due_date')} <= ?`, params: [today()] }), inbox: await s.count('inbox_items', `${col('status')} = 'pending'`) }));
  const money = useGet<any>(can('Finance') ? '/finance/overview' : null); const docs = useGet<any[]>(can('Documents') ? '/documents' : null); const home = useGet<any>(can('Family') ? '/family/upcoming?days=7' : null);
  const items = buildAttention({ tasks: local?.tasks, inbox: local?.inbox, bills: money.data?.dueSoon, documents: docs.data, birthdays: home.data?.birthdays, chores: home.data?.chores, maintenance: home.data?.maintenance }, t);
  return { ...items, reload: () => { money.reload(); docs.reload(); home.reload(); } };
}
