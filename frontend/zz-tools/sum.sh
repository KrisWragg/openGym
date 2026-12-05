#!/bin/bash
# compact table: config, n, regression, mixed, head-only kinds (no-mirror)
grep -E "^[a-z0-9]+ +n=" "$1" | awk '!seen[$1]++' | sed -E 's/^([a-z0-9]+) +n=([0-9]+) ok=([0-9]+) same-bad=([0-9]+) fixed=([0-9]+) regression=([0-9]+) mixed=([0-9]+).*onlyHead\(no-mirror\)=(.*)$/\1 n=\2 fixed=\5 regr=\6 mixed=\7 NM=\8/' | cut -c1-170
