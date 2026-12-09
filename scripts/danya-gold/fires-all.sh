#!/bin/bash
# Run the fires check round by round on the CURRENT code; each fired row writes its proof.
cd .
rm -f audit-reports/danya-fires-proof.jsonl
for r in r1 r2 r3 r4 r5 r6 r7; do
  files=$(python3 -c "import json;print(','.join(json.load(open('scripts/danya-gold/round-map-fires.json'))['$r']))")
  dir=data/danya-build-benchmark-$r; [ $r = r1 ] && dir=data/danya-build-benchmark
  DANYA_RAW_FIRING=1 DANYA_FIRES_FILES=$files DANYA_FACTS_DIR=$dir timeout 3000 nice npx vitest run --reporter=verbose src/services/danyaGoldFires.test.ts > audit-reports/fires-all-$r.log 2>&1
  echo "$r $(grep -oE 'fires: .*' audit-reports/fires-all-$r.log | tail -1) | $(grep -E 'Tests ' audit-reports/fires-all-$r.log | tail -1 | sed 's/\x1b\[[0-9;]*m//g')" >> audit-reports/fires-all.log
done
echo ALLDONE >> audit-reports/fires-all.log
