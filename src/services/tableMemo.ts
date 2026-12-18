/**
 * A read memo that follows its table (walk of David's record, 2026-10-19:
 * the skill profile was rebuilt from all 9,761 evidence rows about ten times
 * per Learn move, and the inaccuracy tally from every mistake row on each
 * turn). The memo is dropped by the TABLE's own write hooks, so every writer
 * invalidates it — present and future — without having to remember to.
 *
 * Dropped twice per write: in the hook (so a read inside the same tick does
 * not return the old value) and again when the write's transaction completes
 * (so a read that started between the hook and the commit, and cached the
 * pre-commit rows, is thrown away too).
 */
import type { Table, Transaction } from 'dexie';
import { onRecordProfileChange } from './recordProfile';

export interface TableMemo<T> {
  /** The memoised value, computing it on the first read after a write. */
  get(): Promise<T>;
  /** Forget the value (tests, or a caller that knows better). */
  clear(): void;
}

/** One table, or several: the memo is dropped by a write to ANY of them (the
 *  skill profile reads the answers AND the slips). */
export function memoOverTable<T>(table: () => Table | readonly Table[], compute: () => Promise<T>): TableMemo<T> {
  let value: Promise<T> | null = null;
  let generation = 0;
  let hooked = false;
  const clear = (): void => { generation += 1; value = null; };
  const onWrite = (trans: Transaction | undefined): void => {
    clear();
    trans?.on('complete', clear);
  };
  const hook = (): void => {
    if (hooked) return;
    hooked = true;
    // The record is per profile: a switch of whose record is read is a new
    // value, exactly like a write.
    onRecordProfileChange(() => { clear(); });
    const picked = table();
    const tables: readonly Table[] = Array.isArray(picked) ? picked : [picked as Table];
    for (const t of tables) {
      // A reopened database (a delete-and-recreate, a schema upgrade) carries
      // rows no hook saw being written. `close` fires on every close, delete
      // and upgrade (Dexie's `_close`). NOT `ready`: on an open database Dexie
      // calls a new `ready` subscriber at once, which threw away the first
      // value computed after registration and computed it a second time.
      t.db.on('close', () => { clear(); });
      t.hook('creating', (_k, _o, trans) => { onWrite(trans); });
      t.hook('updating', (_m, _k, _o, trans) => { onWrite(trans); });
      t.hook('deleting', (_k, _o, trans) => { onWrite(trans); });
    }
  };
  return {
    get(): Promise<T> {
      hook();
      if (value) return value;
      const gen = generation;
      const p = compute().then(
        (v) => v,
        (e: unknown) => { if (generation === gen && value === p) value = null; throw e; },
      );
      value = p;
      return p;
    },
    clear,
  };
}
