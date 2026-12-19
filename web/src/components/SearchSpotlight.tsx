import { useEffect, useState } from 'react';
import { Spotlight, spotlight } from '@mantine/spotlight';
import { IconSearch } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useBase } from '../lib/common';

const ROUTE: Record<string, (id: string) => string> = { note: (id) => `/notes?id=${id}`, task: () => '/tasks', project: () => '/projects', goal: () => '/goals', habit: () => '/habits', event: () => '/calendar', journal: () => '/journal', review: () => '/reviews', vision: () => '/vision' };
const PAGES: [string, string][] = [['Today', '/'], ['Inbox', '/inbox'], ['Tasks', '/tasks'], ['Calendar', '/calendar'], ['Planner', '/planner'], ['Notes', '/notes'], ['Journal', '/journal'], ['Reviews', '/reviews'], ['Wellbeing', '/wellbeing'], ['Analytics', '/analytics'], ['Templates', '/templates'], ['Progress', '/progress']];

/** Ctrl/Cmd+K command palette: jump to a page or search all your records. */
export function SearchSpotlight() {
  const { base, ready } = useBase(); const nav = useNavigate(); const [q, setQ] = useState(''); const [hits, setHits] = useState<any[]>([]);
  useEffect(() => {
    if (!ready || q.trim().length < 2) { setHits([]); return; }
    const t = setTimeout(() => api<any[]>(`${base}/search?q=${encodeURIComponent(q.trim())}`).then(setHits).catch(() => setHits([])), 250);
    return () => clearTimeout(t);
  }, [q, base, ready]);
  const pages = PAGES.filter(([l]) => !q.trim() || l.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Spotlight.Root query={q} onQueryChange={setQ} shortcut={['mod + K']} scrollable maxHeight={420}>
      <Spotlight.Search placeholder="Search everything or jump to a page…" leftSection={<IconSearch size={18} />} aria-label="Search" />
      <Spotlight.ActionsList>
        {pages.map(([l, to]) => <Spotlight.Action key={to} label={l} description="Go to page" onClick={() => nav(to)} />)}
        {hits.map((h) => <Spotlight.Action key={h.type + h.id} label={h.title} description={`${h.type}${h.snippet ? ' · ' + h.snippet : ''}`} onClick={() => nav(ROUTE[h.type]?.(h.id) ?? '/')} />)}
        {pages.length === 0 && hits.length === 0 && <Spotlight.Empty>Nothing found.</Spotlight.Empty>}
      </Spotlight.ActionsList>
    </Spotlight.Root>
  );
}
export const openSearch = () => spotlight.open();
