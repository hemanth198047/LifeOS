import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from './api';

export type Workspace = { id: string; name: string; kind: string; color: string; icon: string; role: string };
const Ctx = createContext<{ workspaces: Workspace[]; current: Workspace | null; setCurrent: (id: string) => void }>({ workspaces: [], current: null, setCurrent: () => {} });
export const useWorkspaces = () => useContext(Ctx);

export function WorkspacesProvider({ children }: { children: ReactNode }) {
  const { data = [] } = useQuery({ queryKey: ['workspaces'], queryFn: () => api<Workspace[]>('/workspaces') });
  const [id, setId] = useState<string | null>(() => localStorage.getItem('lifeos.ws'));
  const current = data.find((w) => w.id === id) ?? data[0] ?? null;
  useEffect(() => { if (current) localStorage.setItem('lifeos.ws', current.id); }, [current]);
  return <Ctx.Provider value={{ workspaces: data, current, setCurrent: setId }}>{children}</Ctx.Provider>;
}
