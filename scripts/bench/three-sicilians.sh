#!/usr/bin/env bash
# THE THREE SICILIAN SPEEDRUNS, measured in ONE pass (David 2026-12-03: "if you
# run a corpus audit, make sure to check for other narrations. don't waste that
# time and data by just looking at one data point").
#
# Per video: the engine reads, the weigh reads (the moves a player weighs, the
# fixture half the bench never had), then ONE bench run with every mining flag
# on — the per-note dump, the misses for EVERY idea kind, REACH, and the fact
# values — so nothing has to be re-run to ask a second question of the data.
#
#   bash scripts/bench/three-sicilians.sh [reads|bench|all]
set -u
cd "$(dirname "$0")/../.."
F=audit-reports/.fixtures
OUT=audit-reports/danya-bench
mkdir -p "$OUT"
LOG=/tmp/three-sicilians.log
: > "$LOG"
say() { echo "[$(TZ=America/Chicago date '+%I:%M:%S %p %Z')] $*" | tee -a "$LOG"; }

# every IdeaKind, so a miss of any kind is kept note by note
KINDS=mate,win-material,trade,recapture,rescue,guard,threat,pressure,tactic,check,prevent,prepare,unpin,develop,castle,king-safety,attack-king,center,space,outpost,file,diagonal,passed-pawn,promote,weakness,tempo,king-activity,route,set-up,choice,order,plan

VIDS="sicilian1:bFLEuc7G7YA sicilian2:CQFSXmfxMV8 sicilian3:ktoa6lk6qNk"
MODE="${1:-all}"

if [ "$MODE" = reads ] || [ "$MODE" = all ]; then
  for v in $VIDS; do
    slug="${v%%:*}"
    notes="$F/notes-$slug.json"
    dir="$F/bench-$slug"; [ "$slug" = sicilian1 ] && dir="$F/danya-bench"
    mkdir -p "$dir"
    n=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$notes','utf8')).notes.length)")
    # PER-ID COVERAGE, never a line count: video 1's reads held 25 rows for 21
    # notes and still missed 6 of them, so `wc -l >= n` passed vacuously and
    # the game-1 numbers were measured on a subset nobody had named.
    miss=$(node scripts/bench/coverage.mjs "$notes" "$dir/reads-0.jsonl")
    if [ "$miss" = 0 ]; then
      say "$slug: reads already complete ($n notes, 0 missing)"
    else
      say "$slug: engine reads, $n notes ($miss missing) -> $dir/reads-0.jsonl"
      node scripts/bench/danya-reads.mjs "$dir" 0/1 14 "$notes" >> "$LOG" 2>&1
      say "$slug: reads done, $(node scripts/bench/coverage.mjs "$notes" "$dir/reads-0.jsonl") still missing of $n"
    fi
    wmiss=$(node scripts/bench/coverage.mjs "$notes" "$dir/weigh-0.jsonl")
    if [ "$wmiss" = 0 ]; then
      say "$slug: weigh reads already complete ($n notes, 0 missing)"
    else
      say "$slug: weigh reads (the moves a player weighs), $n notes ($wmiss missing)"
      npx tsx scripts/bench/danya-weigh-reads.ts "$dir" 0/1 "$notes" >> "$LOG" 2>&1
      say "$slug: weigh done, $(node scripts/bench/coverage.mjs "$notes" "$dir/weigh-0.jsonl") still missing of $n"
    fi
  done
fi

if [ "$MODE" = bench ] || [ "$MODE" = all ]; then
  for v in $VIDS; do
    slug="${v%%:*}"
    dir="$F/bench-$slug"; [ "$slug" = sicilian1 ] && dir="$F/danya-bench"
    say "$slug: bench — built vs said per idea, both composers, REACH, misses, dump"
    DANYA_BENCH=1 \
    DANYA_BENCH_NOTES="$F/notes-$slug.json" \
    DANYA_BENCH_READS="$dir" \
    DANYA_BENCH_EVERY=1 \
    DANYA_BENCH_REACH=1 \
    DANYA_BENCH_MISSES="$KINDS" \
    DANYA_BENCH_DUMP="$OUT/dump-$slug.jsonl" \
    DANYA_BENCH_TAG="$slug" \
      npx vitest run src/services/danyaBench.measure.test.ts >> "$LOG" 2>&1
    say "$slug: bench done -> $OUT/report-$slug.json"
  done
fi
say "ALL DONE"
