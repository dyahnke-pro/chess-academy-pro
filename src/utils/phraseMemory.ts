// phraseMemory — SAY IT ONCE, THEN REFER (the DNA template, David 2026-10-07:
// "teach me x has a lot of repeated phrases"). One lesson measured 150
// "fighting for the center" across 25 lines. An idea is taught in full the
// first time it is said; after that it rotates through shorter references.
// ROTATED, NOT ROLLED: keyed on how often this lesson has already said the
// idea, so a replayed lesson says exactly the same words (resume-safe,
// testable — never Math.random). Text only: no chess judgement lives here.
//
// 🔴 THE MEMORY COUNTS WHAT WAS SAID, NEVER WHAT WAS COMPUTED (builder 27, 2026-12-16, 1671V8LrEwk:
// "They went for g3, which makes luft — the same back-rank insurance." on a luft that was computed
// on an earlier move and never spoken). A phrase picked by `sayIdea` is only NOTED; the surface that
// speaks advances the memory with what it actually said (`phrasesSpoken`), so a computed-and-held
// fact leaves the next saying in its full form.

export type PhraseMemory = Map<string, number>;

/** The phrases picked since the memory last heard what was said: key and the words picked. */
const NOTED = new WeakMap<PhraseMemory, Array<{ key: string; form: string }>>();

export function newPhraseMemory(): PhraseMemory {
  return new Map();
}

/** Note a phrase picked for `key` (the words it will be said in). It counts once it is spoken. */
export function notePhrase(mem: PhraseMemory, key: string, form: string): void {
  const j = NOTED.get(mem) ?? [];
  j.push({ key, form });
  NOTED.set(mem, j);
}

/** The keys picked since the memory last heard what was said (what a computer's read touched). */
export function phrasesNoted(mem: PhraseMemory): string[] {
  return [...new Set((NOTED.get(mem) ?? []).map((n) => n.key))];
}

/** The phrasing for the next saying of `key`: the full form first, then the
 *  short forms in turn, by how often it was SAID. With no memory (a one-off read), always the full form. */
export function sayIdea(mem: PhraseMemory | null | undefined, key: string, forms: readonly string[]): string {
  if (forms.length === 0) return '';
  if (!mem) return forms[0];
  const n = mem.get(key) ?? 0;
  const form = n === 0 || forms.length === 1 ? forms[0] : forms[1 + ((n - 1) % (forms.length - 1))];
  notePhrase(mem, key, form);
  return form;
}

// A noted phrase is found in a spoken line by its words: a phrase is placed mid-sentence ("…, which makes
// luft — …"), so its case and its closing stop are not part of the match.
const body = (form: string): string => form.trim().replace(/[.!?]+$/, '').toLowerCase();

/** WHAT WAS SAID: every noted phrase whose words are in a spoken line counts as said (once a key per
 *  call); everything else noted is forgotten unsaid. Called by the surface with its spoken lines. */
export function phrasesSpoken(mem: PhraseMemory | null | undefined, spoken: readonly string[]): void {
  if (!mem) return;
  const said = spoken.map((s) => s.toLowerCase());
  const keys = new Set<string>();
  for (const n of NOTED.get(mem) ?? []) {
    const b = body(n.form);
    if (b.length > 0 && said.some((s) => s.includes(b))) keys.add(n.key);
  }
  for (const k of keys) mem.set(k, (mem.get(k) ?? 0) + 1);
  NOTED.delete(mem);
}
