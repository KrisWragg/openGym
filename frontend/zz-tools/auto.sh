#!/bin/bash
# usage: [NOMIRROR=last|1 DIFF=1 EFF=1] auto.sh 3|D cfg seed  -> minimised steps, what each version fails, and each step dropped in turn
h=$1; cfg=$2; seed=$3
[ "$h" = D ] && { t=zz-tools/out/aD-$cfg-$seed.txt; test=src/lib/zz-fuzzD.test.js; } || { t=zz-tools/out/a-${NOMIRROR:-free}-$cfg-$seed.txt; test=src/lib/zz-fuzz3.test.js; }
AUTO=1 OUT=$t CFG=$cfg SEED=$seed npx vitest run $test >/dev/null 2>&1
echo "### $h ${NOMIRROR:-free} $cfg $seed"; head -1 $t | cut -c1-250; grep -E "^(main|head) FAILS" $t | cut -c1-300; grep -E "^(steps|DROP)" $t | cut -c1-260
