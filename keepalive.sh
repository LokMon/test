#!/usr/bin/env bash
# Commits the published snapshot when the last commit is at least 30 days old.
set -euo pipefail
age_days=$(( ($(date +%s) - $(git log -1 --format=%ct)) / 86400 ))
if (( age_days < 30 )); then echo "last commit ${age_days}d ago, nothing to do"; exit 0; fi
tmp=$(mktemp)
curl -fsS --retry 3 -o "$tmp" https://lokmon.github.io/test/data/snapshot.json
node -e 'const s = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); if (!s.head || !s.addr) process.exit(1)' "$tmp"
cat "$tmp" > data/snapshot.json
git config user.name 'github-actions[bot]'
git config user.email '41898282+github-actions[bot]@users.noreply.github.com'
git add data/snapshot.json
git commit --allow-empty -m 'Monthly snapshot refresh (keeps the schedule active)'
git push
