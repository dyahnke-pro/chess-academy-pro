#!/usr/bin/env bash
# THE SICILIAN SPEEDRUNS, measured in ONE pass (David 2026-12-03: "if you
# run a corpus audit, make sure to check for other narrations. don't waste that
# time and data by just looking at one data point").
#
# Per video: the engine reads, the weigh reads (the moves a player weighs, the
# fixture half the bench never had), then ONE bench run with every mining flag
# on — the per-note dump, the misses for EVERY idea kind, REACH, and the fact
# values — so nothing has to be re-run to ask a second question of the data.
#
# 🔴 RENAMED from three-sicilians.sh (2026-12-03): it covers NINE videos now, and
# a name that says three is the kind of actively-misleading name this repo renames
# rather than keeps (the Polly rename, CLAUDE.md). David: "run 5 more Sicilian
# games and remeasure". Pass a slug list to scope a run.
#
#   bash scripts/bench/sicilian-bench.sh [reads|bench|all] [slug ...]
set -u
cd "$(dirname "$0")/../.."
F=audit-reports/.fixtures
OUT=audit-reports/danya-bench
mkdir -p "$OUT"
LOG=/tmp/sicilian-bench.log
: > "$LOG"
say() { echo "[$(TZ=America/Chicago date '+%I:%M:%S %p %Z')] $*" | tee -a "$LOG"; }

# every IdeaKind, so a miss of any kind is kept note by note
KINDS=mate,win-material,trade,recapture,rescue,guard,threat,pressure,tactic,check,prevent,prepare,unpin,develop,castle,king-safety,attack-king,center,space,outpost,file,diagonal,passed-pawn,promote,weakness,tempo,king-activity,route,set-up,choice,order,plan

# PICKED BY NOTE RICHNESS, not by the opening alone (2026-12-03). The first
# sicilian2 (CQFSXmfxMV8) was a genuine Sicilian speedrun whose distilled notes
# were move CAPTIONS — "You play the rook to d1.", median 6 words — so the
# 52%/41% it reported measured our output against captions. Checking the
# transcript is not checking the NOTES. `note-richness.mjs` is the guard.
#   sicilian1  bFLEuc7G7YA  Black, 21 notes, median 38  opening+middlegame
#   sicilian2  Q0CTfDwnd3A  WHITE, 34 notes, median 36  opening+middlegame
#   sicilian3  ktoa6lk6qNk  Black, 38 notes, median 23  +4 endgame
#   sicilian4  qhHtJcXkkfg  Black, 58 notes, median 26  +20 ENDGAME
#   sicilian5  cKeN_oR3VEA  WHITE, 34 notes, median 37  Alapin c3
#   sicilian6  fc8rxAMb7xI  Black, 29 notes, median 29  c4 (Botvinnik shape)
#   sicilian7  38QzSkFRn4E  Black, 28 notes, median 25  Nf3 d6 (Najdorf shape)
#   sicilian8  1AMYr01rkHE  Black, 29 notes, median 24  Nf3 Nc6
#   sicilian9  _Y-iXy9b4Ew  Black, 15 notes, median 45  d4 open
# The five were PICKED from the 101 Sicilians in the 439-video bank by corpus note
# richness (>= 12 notes, median >= 15 words) and then for VARIETY of Sicilian, so
# the remeasure is not five Alapins. Their notes are the per-video subset of
# `public/data/voiced-teachings.json`, the same way 2 and 3 were built.
VIDS="sicilian1:bFLEuc7G7YA sicilian2:Q0CTfDwnd3A sicilian3:ktoa6lk6qNk sicilian4:qhHtJcXkkfg sicilian5:cKeN_oR3VEA sicilian6:fc8rxAMb7xI sicilian7:38QzSkFRn4E sicilian8:1AMYr01rkHE sicilian9:_Y-iXy9b4Ew"
# A video whose notes are thinner than this is not teaching prose, and the
# bench refuses it rather than reporting a number against captions.
MIN_MEDIAN_WORDS=15
MODE="${1:-all}"
# Optional slug list: `sicilian-bench.sh bench sicilian5 sicilian6` runs those two.
shift || true
ONLY="$*"
keep() { [ -z "$ONLY" ] && return 0; case " $ONLY " in *" $1 "*) return 0;; esac; return 1; }

if [ "$MODE" = reads ] || [ "$MODE" = all ]; then
  for v in $VIDS; do
    slug="${v%%:*}"
    keep "$slug" || continue
    notes="$F/notes-$slug.json"
    dir="$F/bench-$slug"; [ "$slug" = sicilian1 ] && dir="$F/danya-bench"
    mkdir -p "$dir"
    n=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$notes','utf8')).notes.length)")
    med=$(node scripts/bench/note-richness.mjs "$notes")
    if [ "$med" -lt "$MIN_MEDIAN_WORDS" ]; then
      say "$slug: REFUSED — median $med words a note is captions, not teaching (need >= $MIN_MEDIAN_WORDS)"
      continue
    fi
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
    keep "$slug" || continue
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
