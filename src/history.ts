export interface History<T> {
  past: readonly T[];
  current: T;
  future: readonly T[];
  group?: string;
}

export function createHistory<T>(current: T): History<T> {
  return { past: [], current, future: [] };
}

export function editHistory<T>(history: History<T>, current: T, group?: string): History<T> {
  if (current === history.current) return history;
  const past = group && history.group === group
    ? history.past
    : [...history.past.slice(-79), history.current];
  return { past, current, future: [], group };
}

export function undoHistory<T>(history: History<T>): History<T> {
  if (!history.past.length) return history;
  return {
    past: history.past.slice(0, -1),
    current: history.past[history.past.length - 1],
    future: [history.current, ...history.future],
  };
}

export function redoHistory<T>(history: History<T>): History<T> {
  if (!history.future.length) return history;
  return {
    past: [...history.past, history.current],
    current: history.future[0],
    future: history.future.slice(1),
  };
}
