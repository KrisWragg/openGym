// @vitest-environment happy-dom
// REVIEW 3. Run: N=1500 SHRINK=8 [NOMIRROR=1|last] OUT=out.txt npx vitest run src/lib/zz-fuzz3.test.js
//      CFG=name SEED=n npx vitest run src/lib/zz-fuzz3.test.js   (trace of one seed, minimised)
import { it } from 'vitest'
import { gen, exec, compare, shrink } from './zz-fuzz3-lib.js'
import { appendFileSync, writeFileSync } from 'node:fs'
const OUT = process.env.OUT || 'zz-fuzz3-out.txt'
writeFileSync(OUT, '')
const say = (...xs) => appendFileSync(OUT, xs.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + String.fromCharCode(10))
globalThis.__say = say
globalThis.__only = process.env.K || ''

const H = ['head', 'head', 'head']
const base = { switch: 30, edit: 30, other: 8, sync: 32 }
const het = { hetero: true }
export const CONFIGS = {
  // ---- the earlier reviewer's configurations (every gym the same keys)
  core1: { kinds: H, start: 'gyms', keys: 1, steps: 14, w: base },
  core1skew: { kinds: H, start: 'gyms', keys: 1, steps: 14, skew: true, w: base },
  core1coarse: { kinds: H, start: 'gyms', keys: 1, steps: 14, skew: true, coarse: 40, w: base },
  core2: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: base },
  core2two: { kinds: ['head', 'head'], start: 'gyms', keys: 2, steps: 16, w: base },
  copy: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: { ...base, copy: 10 } },
  gyms: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: { ...base, addgym: 5, delgym: 5 } },
  first: { kinds: H, start: 'nogym', keys: 2, steps: 16, w: { ...base, addgym: 10, delgym: 3 } },
  migrate: { kinds: H, start: 'unmigrated', keys: 2, steps: 14, w: base },
  old143: { kinds: ['head', 'head', 'v143'], start: 'gyms', keys: 2, steps: 16, w: { ...base, upgrade: 2 } },
  old143m: { kinds: ['head', 'v143', 'v143'], start: 'unmigrated', keys: 2, steps: 16, w: { ...base, upgrade: 4 } },
  old146: { kinds: ['head', 'head', 'v146'], start: 'gyms', keys: 2, steps: 16, w: { ...base, upgrade: 2 } },
  mixed: { kinds: ['head', 'v146', 'v143'], start: 'gyms', keys: 2, steps: 16, w: { ...base, upgrade: 2 } },
  restore: { kinds: H, start: 'gyms', keys: 2, steps: 18, w: { ...base, backup: 5, restore: 6, reorder: 6 } },
  restore1: { kinds: ['head', 'head'], start: 'gyms', keys: 1, steps: 14, w: { ...base, backup: 5, restore: 6, reorder: 6 } },
  unit: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: { ...base, unit: 5 } },
  reset: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: { ...base, reset: 3, addgym: 6 } },
  signin: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: { ...base, signin: 8 } },
  tabs: { kinds: H, start: 'gyms', keys: 2, steps: 16, w: { ...base, tab: 20 } },
  all: { kinds: ['head', 'head', 'v146', 'v143'], start: 'gyms', keys: 2, steps: 22, skew: true, coarse: 20, w: { ...base, copy: 4, addgym: 3, delgym: 2, upgrade: 1, backup: 3, restore: 3, reorder: 3, unit: 2, reset: 1, signin: 3, tab: 8 } },
  // ---- review 3: each gym its own keys, keys added and cleared at one gym only
  het: { ...het, kinds: H, start: 'gyms', steps: 16, w: base },
  hetlong: { ...het, kinds: H, start: 'gyms', steps: 26, w: { switch: 22, edit: 34, other: 8, sync: 36 } },
  hettwo: { ...het, kinds: ['head', 'head'], start: 'gyms', steps: 16, w: base },
  hetskew: { ...het, kinds: H, start: 'gyms', steps: 16, skew: true, coarse: 40, w: base },
  hetcopy: { ...het, kinds: H, start: 'gyms', steps: 16, w: { ...base, copy: 12 } },
  hetgyms: { ...het, kinds: H, start: 'gyms', steps: 16, w: { ...base, addgym: 5, delgym: 5 } },
  hetrestore: { ...het, kinds: H, start: 'gyms', steps: 18, w: { ...base, backup: 5, restore: 6, reorder: 6 } },
  hetsignin: { ...het, kinds: H, start: 'gyms', steps: 16, w: { ...base, signin: 8 } },
  hettabs: { ...het, kinds: H, start: 'gyms', steps: 16, w: { ...base, tab: 20 } },
  hetunit: { ...het, kinds: H, start: 'gyms', steps: 16, w: { ...base, unit: 5 } },
  het143: { ...het, kinds: ['head', 'head', 'v143'], start: 'gyms', steps: 16, w: { ...base, upgrade: 2 } },
  het146: { ...het, kinds: ['head', 'head', 'v146'], start: 'gyms', steps: 16, w: { ...base, upgrade: 2 } },
  hetmixed: { ...het, kinds: ['head', 'v146', 'v143'], start: 'gyms', steps: 16, w: { ...base, upgrade: 2 } },
  hetall: { ...het, kinds: ['head', 'head', 'v146', 'v143'], start: 'gyms', steps: 22, skew: true, coarse: 20, w: { ...base, copy: 4, addgym: 3, delgym: 2, upgrade: 1, backup: 3, restore: 3, reorder: 3, unit: 2, reset: 1, signin: 3, tab: 8 } },
  // ---- review 3: lists and profiles from before stamps (no `_ts` on the kg entries, none on a profile)
  bare: { bare: true, kinds: H, start: 'gyms', keys: 2, steps: 16, w: base },
  baremig: { bare: true, kinds: H, start: 'unmigrated', keys: 2, steps: 14, w: base },
  bare143: { bare: true, kinds: ['head', 'v143', 'v143'], start: 'unmigrated', keys: 2, steps: 16, w: { ...base, upgrade: 4 } },
  barehet: { bare: true, ...het, kinds: H, start: 'gyms', steps: 16, w: base },
}
const HW = process.env.WORLD || 'head'
if (process.env.NOMIRROR) for (const c of Object.values(CONFIGS)) { c.noMirror = process.env.NOMIRROR === 'last' ? 'last' : true; c.steps += 6 }
const INV = x => x.startsWith('INV:') || x === 'PINGPONG' || x === 'DIVERGE' || x.startsWith('TOPOWN')

it('fuzz', () => {
  const only = process.env.CFG
  const N = Number(process.env.N) || 1500
  if (process.env.SEED) {
    const cfg = CONFIGS[only], seed = Number(process.env.SEED)
    let actions = process.env.ACTIONS ? JSON.parse(process.env.ACTIONS) : gen(seed, cfg)
    const c0 = compare(cfg, actions, seed, HW)
    say('mirror', c0.mirror, 'class', c0.cls, 'onlyHead', c0.onlyHead, 'onlyMain', c0.onlyMain)
    if (c0.onlyHead.length && !process.env.NOSHRINK) { const w = c0.onlyHead.find(INV) || c0.onlyHead.find(x => x.startsWith('LOST')) || c0.onlyHead[0]; actions = shrink(cfg, actions, seed, x => x.split('|')[0] === w.split('|')[0], HW, !c0.mirror) }
    say('actions', JSON.stringify(actions))
    if (process.env.AUTO) {
      // each step dropped in turn: does 1.4.6 then fail what only the fix failed? (was it right through that step alone)
      const keys = c0.onlyHead
      say('steps', actions.map((x, i) => i + ':' + x.type + '.' + x.d).join(' '))
      for (let i = 0; i < actions.length; i++) {
        const c = compare(cfg, actions.filter((_, j) => j !== i), seed, HW)
        const both = keys.filter(k => c.m.fails.has(k) && c.h.fails.has(k)), neither = keys.filter(k => !c.m.fails.has(k) && !c.h.fails.has(k))
        say('DROP', i, actions[i].type + '.' + actions[i].d, c.cls, c.mirror ? 'mirror' : 'clean', 'both-fail', JSON.stringify(both), 'neither', JSON.stringify(neither), 'onlyHead', JSON.stringify(c.onlyHead), 'onlyMain', JSON.stringify(c.onlyMain))
      }
    }
    for (const world of ['main', HW]) { const r = exec(world, cfg, actions, seed, true); say(world, 'FAILS', r.detail) }
    return
  }
  const rows = []
  const names = only ? only.split(',') : (process.env.SET === 'het' ? Object.keys(CONFIGS).filter(n => n.startsWith('het') || n.startsWith('bare')) : process.env.SET === 'old' ? Object.keys(CONFIGS).filter(n => !n.startsWith('het') && !n.startsWith('bare')) : Object.keys(CONFIGS))
  for (const name of names) {
    const cfg = CONFIGS[name]
    const count = { 'same-ok': 0, 'same-bad': 0, fixed: 0, regression: 0, mixed: 0 }, clean = { n: 0, 'same-ok': 0, 'same-bad': 0, fixed: 0, regression: 0, mixed: 0 }
    const inv = {}, reg = [], sigs = {}, regKinds = {}, regAll = {}
    for (let seed = 1; seed <= N; seed++) {
      const actions = gen(seed, cfg)
      const c = compare(cfg, actions, seed, HW)
      count[c.cls]++
      if (process.env.LIST && (c.cls === 'regression' || c.cls === 'mixed')) say('SEED', name, seed, c.cls, c.mirror ? 'mirror' : 'clean', JSON.stringify(c.onlyHead), 'main-only', JSON.stringify(c.onlyMain))
      if (!c.mirror) { clean.n++; clean[c.cls]++ }
      for (const x of c.h.fails) if (INV(x)) inv[x.split('|')[0]] = (inv[x.split('|')[0]] || 0) + 1
      if (c.onlyHead.length) for (const k of new Set(c.onlyHead.map(x => x.split('|')[0]))) regAll[k] = (regAll[k] || 0) + 1
      if (c.onlyHead.length && !c.mirror) { reg.push(seed); const kinds = new Set(c.onlyHead.map(x => x.split('|')[0])); for (const k of kinds) regKinds[k] = (regKinds[k] || 0) + 1 }
    }
    // the regressions, minimised and grouped by the kinds of action left
    for (const seed of reg.slice(0, Number(process.env.SHRINK) || 25)) {
      const actions = gen(seed, cfg)
      const c = compare(cfg, actions, seed, HW)
      const w = c.onlyHead.find(INV) || c.onlyHead.find(x => x.startsWith('LOST')) || c.onlyHead[0]
      const small = shrink(cfg, actions, seed, x => x.split('|')[0] === w.split('|')[0], HW, true)
      const sig = w.split('|')[0] + ' :: ' + small.map(a => a.type + '.' + a.d).join(' ')
      ;(sigs[sig] = sigs[sig] || []).push(seed)
    }
    rows.push(`${name.padEnd(12)} n=${N} ok=${count['same-ok']} same-bad=${count['same-bad']} fixed=${count.fixed} regression=${count.regression} mixed=${count.mixed} | no-mirror n=${clean.n} ok=${clean['same-ok']} same-bad=${clean['same-bad']} fixed=${clean.fixed} regression=${clean.regression} mixed=${clean.mixed} | inv=${JSON.stringify(inv)} onlyHead(all)=${JSON.stringify(regAll)} onlyHead(no-mirror)=${JSON.stringify(regKinds)}`)
    say(rows[rows.length - 1])
    for (const [sig, seeds] of Object.entries(sigs).sort((a, b) => b[1].length - a[1].length)) say(`    ${String(seeds.length).padStart(3)}x ${sig}   seeds ${seeds.slice(0, 4).join(',')}`)
  }
  say('\n' + rows.join('\n'))
}, 3600000)
