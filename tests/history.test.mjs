import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistory, editHistory, redoHistory, undoHistory } from '../src/history.ts';

test('grouped edits undo and redo as one step', () => {
  const initial = { scale: 1 };
  const moved = editHistory(editHistory(createHistory(initial), { scale: 1.1 }, 'drag'), { scale: 2 }, 'drag');
  assert.equal(moved.past.length, 1);
  const undone = undoHistory(moved);
  assert.equal(undone.current, initial);
  assert.equal(redoHistory(undone).current, moved.current);
  assert.equal(editHistory(undone, { scale: 3 }).future.length, 0);
});
