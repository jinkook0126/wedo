import { createContext, useContext, useState, type ReactNode } from 'react';

import { memos as initialMemos, type Memo } from '@/constants/memo-data';

type MemoInput = Omit<Memo, 'id'>;

type MemosContextValue = {
  memos: Memo[];
  addMemo: (memo: MemoInput) => string;
  updateMemo: (id: string, patch: Partial<MemoInput>) => void;
  removeMemo: (id: string) => void;
  removeMemos: (ids: string[]) => void;
};

const MemosContext = createContext<MemosContextValue | null>(null);

export function MemosProvider({ children }: { children: ReactNode }) {
  const [memos, setMemos] = useState(initialMemos);

  const addMemo = (memo: MemoInput) => {
    const id = `m${Date.now()}`;
    setMemos((prev) => [{ id, ...memo }, ...prev]);
    return id;
  };

  const updateMemo = (id: string, patch: Partial<MemoInput>) => {
    setMemos((prev) => prev.map((memo) => (memo.id === id ? { ...memo, ...patch } : memo)));
  };

  const removeMemo = (id: string) => {
    setMemos((prev) => prev.filter((memo) => memo.id !== id));
  };

  const removeMemos = (ids: string[]) => {
    const drop = new Set(ids);
    setMemos((prev) => prev.filter((memo) => !drop.has(memo.id)));
  };

  return (
    <MemosContext.Provider value={{ memos, addMemo, updateMemo, removeMemo, removeMemos }}>
      {children}
    </MemosContext.Provider>
  );
}

export function useMemos() {
  const value = useContext(MemosContext);
  if (!value) throw new Error('useMemos must be used within MemosProvider');
  return value;
}
