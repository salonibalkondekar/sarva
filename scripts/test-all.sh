#!/bin/bash
# Runs every test suite, 4 at a time, and logs each to $LOG/<name>.log
# Needs the dev server (npm run dev) and a build (for dist/search-index.json). JOBS=4 by default.
# Results: tests/out/full/_summary.txt, and one log per suite.
cd "$(dirname "$0")/.."
LOG=tests/out/full; rm -rf $LOG; mkdir -p $LOG
jobs_list=()
for f in tests/*.mjs; do b=$(basename $f .mjs); case $b in lib|make-*|_*|smoke-all) continue;; esac; jobs_list+=("$b"); done
for i in 1 2 3 4; do jobs_list+=("smoke-$i"); done
run() {
  local n=$1 t0=$(date +%s)
  if [[ $n == smoke-* ]]; then SHARD=${n#smoke-}/4 node tests/smoke-all.mjs > $LOG/$n.log 2>&1
  else node tests/$n.mjs > $LOG/$n.log 2>&1; fi
  echo "$n exit=$? $(( $(date +%s)-t0 ))s $(tail -1 $LOG/$n.log)" >> $LOG/_summary.txt
}
export -f run; export LOG
printf '%s\n' "${jobs_list[@]}" | xargs -P "${JOBS:-4}" -I{} bash -c 'run {}'
echo ALL DONE >> $LOG/_summary.txt
