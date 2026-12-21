#!/usr/bin/env bash
# One-screen accuracy and regression scorecard for the shared engine.
# Usage: tools/scorecard.sh [project-root]   (default: the folder this script sits in, one level up)
ROOT="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
cd "$ROOT" || exit 1
fail=0
run() { node "engine/$1.js" > "/tmp/sc.$1.$$" 2>&1 || { echo "FAIL  $1 (exit $?)"; fail=1; }; }
for t in test test-v031 test-v04 test-v041 test-v042 test-v043 test-v046 test-durability calibrate calibrate-induction check-boost compare-drive; do run "$t"; done
echo "== rules (engine/test.js)"
grep -E "PROBLEMS|cal MISS" "/tmp/sc.test.$$"
echo "== benchmarks (engine/calibrate.js)"
grep -E "within 5%" "/tmp/sc.calibrate.$$"
echo "== big twin-turbo proxy (engine/check-boost.js)"
sed -n '/Big twin turbo proxy/,/^LT1/p' "/tmp/sc.check-boost.$$" | head -8
echo "== supercharger references (engine/calibrate-induction.js)"
sed -n '/External references/,/^chevrolet/p' "/tmp/sc.calibrate-induction.$$" | head -7
echo "== durability"
tail -1 "/tmp/sc.test-durability.$$"
echo "== python sims"
GAME_DATA=game/data python3 game/sim/test_sim.py 2>&1 | grep PROBLEMS | head -1
GAME_DATA=game/data python3 game/sim/test_build02_step1.py 2>&1 | grep PROBLEMS | head -1
(cd engine_studio && node test.cjs >/dev/null 2>&1) || { echo "FAIL  engine_studio/test.cjs"; fail=1; }
rm -f /tmp/sc.*.$$
[ $fail = 0 ] && echo "ALL SUITES EXIT 0" || echo "SOME SUITES FAILED"
exit $fail
