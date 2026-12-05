#!/bin/bash
# usage: tr.sh cfg seed kindprefix [maxlines]   -> prototype's side of the trace, compact
cfg=$1; seed=$2; k=$3; n=${4:-60}
K=$k WORLD=head OUT=zz-tools/out/tD-$cfg-$seed.txt CFG=$cfg SEED=$seed npx vitest run src/lib/zz-fuzzD.test.js >/dev/null 2>&1
head -1 zz-tools/out/tD-$cfg-$seed.txt | cut -c1-200
grep -E "FAILS" zz-tools/out/tD-$cfg-$seed.txt | cut -c1-300
awk '/^\[head\]/{p=1} /^\[main\]/{p=0} p' zz-tools/out/tD-$cfg-$seed.txt | grep -v "^actions" | sed -E 's/ ed\.bar=[0-9]+ ed\.ord=[0-9]+//; s/"(plates|dumbbells|barDefaults|stackWeights)":/\1:/g; s/_ts=[0-9]+$//' | cut -c1-190 | head -$n
