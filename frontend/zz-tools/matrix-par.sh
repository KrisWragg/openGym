#!/bin/bash
# Same four modes as matrix.sh, run side by side (4 cores). Run from frontend/: bash zz-tools/matrix-par.sh
O=${O:-$(pwd)/zz-tools/out}
mkdir -p "$O"; rm -f "$O"/m-*.txt
N=1500 SHRINK=4 NOMIRROR=last OUT=$O/m-last.txt npx vitest run src/lib/zz-fuzz3.test.js > "$O/m-last.log" 2>&1 &
N=1500 SHRINK=4 NOMIRROR=1 OUT=$O/m-strict.txt npx vitest run src/lib/zz-fuzz3.test.js > "$O/m-strict.log" 2>&1 &
N=1000 SHRINK=4 OUT=$O/m-free.txt npx vitest run src/lib/zz-fuzz3.test.js > "$O/m-free.log" 2>&1 &
N=1500 SHRINK=4 DIFF=1 NOMIRROR=1 EFF=1 OUT=$O/m-D.txt npx vitest run src/lib/zz-fuzzD.test.js > "$O/m-D.log" 2>&1 &
wait
for f in m-last m-strict m-free m-D; do bash zz-tools/sum.sh "$O/$f.txt" | awk -v f=$f '{for(i=1;i<=NF;i++){split($i,a,"=");if(a[1]=="n")n+=a[2];if(a[1]=="fixed")x+=a[2];if(a[1]=="regr")r+=a[2];if(a[1]=="mixed")m+=a[2]}} END{print f, "runs="n, "fixed="x, "regr="r, "mixed="m}'; done
