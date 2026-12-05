#!/bin/bash
# Every regression and mixed seed of the setups that have any. From frontend/: bash zz-tools/list.sh  (zz-tools/out/l-*.txt)
O=$(pwd)/zz-tools/out
LIST=1 N=1500 SHRINK=1 NOMIRROR=last CFG=old143,old143m,old146,mixed,restore1,all,hetskew,hetrestore,hetsignin,hettabs,het143,het146,hetmixed,hetall,bare,bare143,barehet OUT=$O/l-last.txt npx vitest run src/lib/zz-fuzz3.test.js > /dev/null 2>&1 &
LIST=1 N=1500 SHRINK=1 NOMIRROR=1 CFG=old143,old143m,restore,restore1,all,hetlong,hetskew,hetcopy,hetrestore,hetsignin,hettabs,het143,hetmixed,hetall,bare,bare143,barehet OUT=$O/l-strict.txt npx vitest run src/lib/zz-fuzz3.test.js > /dev/null 2>&1 &
LIST=1 N=1000 SHRINK=1 CFG=core1coarse,first,migrate,old143,old143m,old146,mixed,restore,restore1,reset,signin,all,hetskew,hetrestore,hettabs,hetmixed,hetall,baremig,bare143 OUT=$O/l-free.txt npx vitest run src/lib/zz-fuzz3.test.js > /dev/null 2>&1 &
(for c in core2 core2two copy gyms old143 old143m old146 mixed restore restore1 unit reset signin tabs all; do LIST=1 N=1500 SHRINK=1 DIFF=1 NOMIRROR=1 EFF=1 CFG=$c OUT=$O/l-D-$c.txt npx vitest run src/lib/zz-fuzzD.test.js > /dev/null 2>&1; done; cat $O/l-D-*.txt > $O/l-D.txt) &
wait
grep -h "^SEED" $O/l-last.txt | sed 's/^SEED/last/' > $O/seeds.txt
grep -h "^SEED" $O/l-strict.txt | sed 's/^SEED/strict/' >> $O/seeds.txt
grep -h "^SEED" $O/l-free.txt | sed 's/^SEED/free/' >> $O/seeds.txt
grep -h "^SEED" $O/l-D.txt | sed 's/^SEED/D/' >> $O/seeds.txt
wc -l $O/seeds.txt
