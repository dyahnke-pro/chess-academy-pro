#!/bin/bash
# Every 10 minutes: push every danya-build-* branch, and commit the build's
# /tmp data (bank engine reads, tagger output, agent gold work) to the
# danya-build-data branch, so a container reset loses at most 10 minutes.
REPO=/home/claude/chess-academy-pro
DATA=/home/claude/wt-data
while true; do
  cd $REPO
  for b in claude/danya-decision-test $(git branch --format='%(refname:short)' | grep danya-build); do
    git push -q origin "$b" >/dev/null 2>&1
  done
  mkdir -p $DATA/data/danya-build-backup
  [ -f /tmp/bankreads/reads.jsonl ] && cp /tmp/bankreads/reads.jsonl $DATA/data/danya-build-backup/bank-reads.jsonl
  [ -d /tmp/danya-table/tags ] && mkdir -p $DATA/data/danya-build-backup/tags && cp -r /tmp/danya-table/tags/. $DATA/data/danya-build-backup/tags/
  for d in out check sweep; do [ -d /tmp/tgold/$d ] && mkdir -p $DATA/data/danya-build-backup/gold-$d && cp /tmp/tgold/$d/*.json $DATA/data/danya-build-backup/gold-$d/ 2>/dev/null; done
  cd $DATA && git add -A data/danya-build-backup >/dev/null 2>&1 && git commit -qm "backup: danya build data $(date -u +%FT%TZ)" >/dev/null 2>&1; git push -q origin danya-build-data >/dev/null 2>&1
  echo "$(date) backed up" >> /tmp/backup-loop.log
  sleep 600
done
