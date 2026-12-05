#!/bin/bash
# usage: [NOMIRROR=1 ...] drop.sh 3|D cfg seed "i,j"  -> the seed's minimised actions (from tr.sh / trD.sh) without
# those steps (0-based), run again: prints the steps and what each version then fails. No indices: just lists the steps.
h=$1; cfg=$2; seed=$3; drop=$4
[ "$h" = D ] && { t=zz-tools/out/tD-$cfg-$seed.txt; test=src/lib/zz-fuzzD.test.js; } || { t=zz-tools/out/t-$cfg-$seed.txt; test=src/lib/zz-fuzz3.test.js; }
acts=$(grep -m1 '^actions ' $t | sed 's/^actions //')
new=$(node -e 'const a=JSON.parse(process.argv[1]);const d=new Set((process.argv[2]||"").split(",").filter(Boolean).map(Number));const k=a.filter((_,i)=>!d.has(i));console.error(a.map((x,i)=>(d.has(i)?"-":"")+i+":"+x.type+"."+x.d).join(" "));console.log(JSON.stringify(k))' "$acts" "$drop")
[ -z "$drop" ] && exit 0
ACTIONS="$new" NOSHRINK=1 OUT=zz-tools/out/drop.txt CFG=$cfg SEED=$seed npx vitest run $test >/dev/null 2>&1
head -1 zz-tools/out/drop.txt | cut -c1-250; grep FAILS zz-tools/out/drop.txt | cut -c1-300
