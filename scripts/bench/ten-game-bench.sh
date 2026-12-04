#!/usr/bin/env bash
# THE TEN-GAME BENCH — 5 WHITE, 5 BLACK (David 2026-12-04: "Pick 10 games. 5
# white and 5 black" / "We are matching the review portion of his speed run
# videos to our coaches review narrations").
#
# Same three stages as sicilian-bench.sh — engine reads, weigh reads, then ONE
# bench run with every mining flag on — over the ten fixtures that
# build-10g-fixtures.mjs writes. Per CLAUDE.md's passive-work rule: every stage
# is resumable note by note, writes a progress line, and runs at most PAR games
# at once so no single process goes near the 2 h background limit.
#
# 🔴 HIS SIDE IS HIS OWN WORDS (`DANYA_BENCH_SPEECH=1`): the FEN-keyed video
# dump, 93% of the bank's 22,888 moves, 100% of these ten games' notes. The
# notes supply the BOARDS; scoring our output against the notes' own prose
# scores us against our paraphrase of him.
#
#   bash scripts/bench/ten-game-bench.sh [reads|bench|all] [slug ...]
set -u
cd "$(dirname "$0")/../.."
F=audit-reports/.fixtures
OUT=audit-reports/danya-bench
mkdir -p "$OUT"
LOG=/tmp/ten-game-bench.log
say() { echo "[$(TZ=America/Chicago date '+%I:%M:%S %p %Z')] $*" | tee -a "$LOG"; }

# every IdeaKind, so a miss of any kind is kept note by note
KINDS=mate,win-material,trade,recapture,rescue,guard,threat,pressure,tactic,check,prevent,prepare,unpin,develop,castle,king-safety,attack-king,center,space,outpost,file,diagonal,passed-pawn,promote,weakness,tempo,king-activity,route,set-up,choice,order,plan

SLUGS="w1-jobava w2-carokann w3-alekhine w4-kid-averbakh w5-threeknights b1-alapin b2-vienna b3-speedrun2000 b4-najdorf b5-kid"
# 4 cores: three engine shards leave one for the shell and the writes. More
# shards than cores does not read faster, it only makes every one of them slow
# enough to look wedged.
PAR="${PAR:-3}"
MODE="${1:-all}"
shift || true
ONLY="$*"
keep() { [ -z "$ONLY" ] && return 0; case " $ONLY " in *" $1 "*) return 0;; esac; return 1; }
dirOf() { echo "$F/bench-$1"; }

if [ "$MODE" = reads ] || [ "$MODE" = all ]; then
  say "READS — $PAR games at a time"
  n=0
  for slug in $SLUGS; do
    keep "$slug" || continue
    notes="$F/notes-$slug.json"
    dir=$(dirOf "$slug"); mkdir -p "$dir"
    (
      total=$(node -e "console.log(JSON.parse(require('fs').readFileSync('$notes','utf8')).notes.length)")
      miss=$(node scripts/bench/coverage.mjs "$notes" "$dir/reads-0.jsonl" 2>/dev/null || echo "$total")
      if [ "$miss" = 0 ]; then
        say "$slug: reads already complete ($total notes)"
      else
        say "$slug: engine reads, $total notes ($miss missing)"
        node scripts/bench/danya-reads.mjs "$dir" 0/1 14 "$notes" >> "$LOG" 2>&1
        say "$slug: reads done, $(node scripts/bench/coverage.mjs "$notes" "$dir/reads-0.jsonl") still missing of $total"
      fi
      wmiss=$(node scripts/bench/coverage.mjs "$notes" "$dir/weigh-0.jsonl" 2>/dev/null || echo "$total")
      if [ "$wmiss" = 0 ]; then
        say "$slug: weigh already complete ($total notes)"
      else
        say "$slug: weigh reads, $total notes ($wmiss missing)"
        npx tsx scripts/bench/danya-weigh-reads.ts "$dir" 0/1 "$notes" >> "$LOG" 2>&1
        say "$slug: weigh done, $(node scripts/bench/coverage.mjs "$notes" "$dir/weigh-0.jsonl") still missing of $total"
      fi
    ) &
    n=$((n+1))
    [ $((n % PAR)) = 0 ] && wait
  done
  wait
  say "READS STAGE DONE"
fi

# THE BENCH RUNS ONE GAME AT A TIME, ALONE. Unlike the reads (fixed-depth engine
# output, deterministic however starved), the bench is a vitest run whose rows a
# starved box turns into timeouts that read exactly like product failures —
# CLAUDE.md's "never run audits beside ship-check", one layer down.
if [ "$MODE" = bench ] || [ "$MODE" = all ]; then
  for slug in $SLUGS; do
    keep "$slug" || continue
    dir=$(dirOf "$slug")
    say "$slug: bench — built vs said per idea, his own words, REACH, misses, dump"
    DANYA_BENCH=1 \
    DANYA_BENCH_NOTES="$F/notes-$slug.json" \
    DANYA_BENCH_READS="$dir" \
    DANYA_BENCH_SPEECH=1 \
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
