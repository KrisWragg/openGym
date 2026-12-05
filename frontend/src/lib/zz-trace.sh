#!/bin/sh
# usage (from frontend/): sh src/lib/zz-trace.sh <cfg> <seed> [kind-prefix] [world]   (NOMIRROR from the environment)
cfg=$1; seed=$2; kind=$3
K=$kind WORLD=${4:-head} OUT=zz-t-$cfg-$seed.txt CFG=$cfg SEED=$seed npx vitest run src/lib/zz-fuzz3.test.js 2>&1 | grep -E "failed|Error"
echo "== $cfg $seed"
head -1 zz-t-$cfg-$seed.txt | cut -c1-300
if [ -n "$kind" ]; then grep -v "^actions" zz-t-$cfg-$seed.txt | cut -c1-360; else grep -E "^\[(main|head|fix)\] [0-9]|FAILS" zz-t-$cfg-$seed.txt | cut -c1-220; fi
