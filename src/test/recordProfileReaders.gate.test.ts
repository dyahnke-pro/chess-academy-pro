// THE RECORD IS READ PER PROFILE (PLAN-KIDS-PERSONA, David 2026-12-17). Every
// read of a record store that is not scoped by a game (games are the main
// profile's) must keep only the active profile's rows — `ofActiveProfile`, the
// profile-scoped mirror, or a `profileId` index read. A file that genuinely
// works on every profile's rows (backup, repair, the deletion of a profile)
// is named here with its reason.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const TABLES = 'misconceptionTags|capabilityEvidence|learnFocusResults|puzzleMisses|missionResults';
const READ = new RegExp(`db\\.(?:${TABLES})\\.[^;]*?\\.(?:toArray|count|last|first|each|uniqueKeys|primaryKeys|keys)\\(`);
const SCOPED = /where\('sourceGameId'\)|where\('profileId'\)|ofActiveProfile|profileOfRow|\.get\(|bulkGet/;

const EXEMPT: Record<string, string> = {
  'src/services/dbService.ts': 'backup export and profile deletion: every profile, by design (children excluded there by consent)',
  'src/services/syncService.ts': 'cloud backup: every profile, filtered by the child-consent rule there',
  'src/services/capabilityDateRepair.ts': 'a date repair over every stored row, profile untouched',
  'src/services/misconceptionRulesBackfill.ts': 'a rules backfill over every stored row, profile untouched',
  'src/services/recordReprice.ts': 'reprices rows by game',
  'src/services/bucketPipelineAudit.ts': 'a developer audit of the whole pipeline',
  'src/services/recordMirror.ts': 'the mirror reads the whole table once and scopes it per profile in `profileScoped`',
  'src/services/dataDrop.ts': 'the owner data drop, filtered by the child-consent rule there',
  'src/services/recordProfileData.ts': 'the children\'s data rules: reads every profile to filter and delete',
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

describe('every record read is scoped to the active profile', () => {
  it('no unscoped whole-table read outside the named exemptions', () => {
    const offenders: string[] = [];
    for (const f of files('src')) {
      if (f.startsWith('src/test/') || EXEMPT[f]) continue;
      const src = readFileSync(f, 'utf8');
      // One statement per `;` — a read written over several lines is one read.
      for (const stmt of src.split(';')) {
        const code = stmt.split('\n').filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join('\n');
        if (READ.test(code) && !SCOPED.test(code)) offenders.push(`${f}: ${code.trim().slice(0, 120)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('every exemption still names a real file', () => {
    for (const f of Object.keys(EXEMPT)) {
      expect(() => statSync(f), f).not.toThrow();
    }
  });
});
