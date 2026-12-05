// @vitest-environment happy-dom
// Review 3, further repros. Each runs the same script against main's module and HEAD's and prints both.
import { it, expect } from 'vitest'
import { world, startAt, stack, gym, show, clone } from './zz-r3-util.js'
const say = (...a) => console.log(...a)
const J = JSON.stringify
const bareOf = e => { if (!e || typeof e !== 'object') return e; const { _ts, _l, ...r } = e; return r }

// R2: a backup restored (replace) on A; C, offline since before the mistake the restore undoes, then
// edits ANOTHER unit's plates at the same gym and syncs. The restored kg list is the restore's
// (stamped as the latest choice), yet HEAD hands the gym C's old kg list.
function r2(name) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.plates = { kg: { 20: 2, _ts: t }, lb: { 45: 2, _ts: t } } }, g1: (S, t) => { S.plates = { kg: { 10: 2, _ts: t } } } })
  let server = clone(base), A = clone(base), C = clone(base)
  A = W.change(A, s => { s.plates = { ...s.plates, kg: { 25: 4, _ts: 5000 } } }, 5000); server = clone(A)
  const backup = clone(A)                                    // the backup: kg = 4 x 25
  A = W.change(A, s => { s.plates = { ...s.plates, kg: { 15: 6, _ts: 5100 } } }, 5100); server = clone(A)   // the mistake
  A = W.replace(A, server, backup, 6000); server = clone(A)   // restored: kg = 4 x 25 again
  const afterRestore = bareOf(gym(A, 'g0').plates.kg)
  C = W.change(C, s => { s.plates = { ...s.plates, lb: { 35: 2, _ts: 7000 } } }, 7000)   // C never saw any of it
  C = W.merge(C, server); server = clone(C)
  C = W.idle(C, 8000); server = clone(C)
  return { afterRestore, kg: bareOf(gym(server, 'g0').plates.kg), top: bareOf(server.plates.kg), lb: bareOf(gym(server, 'g0').plates.lb), S: server }
}
it('R2 restore, then another device edits another unit at the same gym', () => {
  const m = r2('main'), h = r2('head')
  say('R2 main: after restore', J(m.afterRestore), '| end g0.kg =', J(m.kg), 'top.kg =', J(m.top), 'g0.lb =', J(m.lb))
  say('R2 head: after restore', J(h.afterRestore), '| end g0.kg =', J(h.kg), 'top.kg =', J(h.top), 'g0.lb =', J(h.lb))
  expect(J(h.kg)).toBe(J(m.kg))
})

// R4: no list is edited anywhere. A goes to g1, syncs, goes back to g0 (not synced yet). C, at g0 and
// behind, makes a change that has nothing to do with equipment and syncs; then A syncs; then C pulls.
// g1 has no stack for m1 and its own kg plates. `bare`: the kg entries carry no `_ts` (lists from before stamps).
function r4(name, bare) {
  const W = world(name)
  const kg = (n, t) => (bare ? { [n]: 2 } : { [n]: 2, _ts: t })
  const base = startAt({
    g0: (S, t) => { S.plates = { kg: kg(20, t) }; S.stackWeights = { m1: stack([5, 10], t) } },
    g1: (S, t) => { S.plates = { kg: kg(10, t) }; S.stackWeights = { m2: stack([7, 14], t) }; S.dumbbells = { none: { on: true, _ts: t } } },
  })
  const before = clone(base)
  let server = clone(base), A = clone(base), C = clone(base)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g1', 5000) }, 5000); server = clone(A)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g0', 5100) }, 5100)
  C = W.idle(C, 5200)
  C = W.merge(C, server); server = clone(C)
  A = W.merge(A, server); server = clone(A)
  C = clone(server)
  C = W.idle(C, 6000); server = clone(C)
  const g = id => gym(server, id), b = id => gym(before, id)
  return {
    g1kg: [J(bareOf(b('g1').plates.kg)), J(bareOf(g('g1').plates.kg))],
    g1stacks: [Object.keys(b('g1').stackWeights).join(), Object.keys(g('g1').stackWeights).join()],
    g0stacks: [Object.keys(b('g0').stackWeights).join(), Object.keys(g('g0').stackWeights).join()],
    g0none: [J(b('g0').dumbbells?.none?.on), J(g('g0').dumbbells?.none?.on)],
  }
}
for (const bare of [false, true]) it(`R4 no edit at all, two switches and an unrelated change${bare ? ' (kg lists without a stamp)' : ''}`, () => {
  const m = r4('main', bare), h = r4('head', bare)
  for (const [n, r] of [['main', m], ['head', h]]) say(`R4${bare ? 'b' : ''} ${n}: g1.plates.kg ${r.g1kg[0]} -> ${r.g1kg[1]} | g1 stacks [${r.g1stacks[0]}] -> [${r.g1stacks[1]}] | g0 stacks [${r.g0stacks[0]}] -> [${r.g0stacks[1]}] | g0 "no dumbbells" ${r.g0none[0]} -> ${r.g0none[1]}`)
  expect(J(h)).toBe(J(m))
})

// R5: the round trip of R1, but the stale device is the one that made the round trip's gym edit impossible to see:
// one device only edits, the other only switches (two devices in all). A edits m1 at g0 and syncs. B pulls,
// goes to g1 and back to g0, syncs. A, which did not pull since, edits m2 at g0 and syncs.
function r5(name) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.stackWeights = { m1: stack([5, 10], t), m2: stack([7, 14], t) } }, g1: (S, t) => { S.stackWeights = { m1: stack([50], t) } } })
  let server = clone(base), A = clone(base), B = clone(base), C = clone(base)
  // C (a third device, long offline) is the stale one; A and B are the phone and the tablet in daily use
  A = W.change(A, s => { s.stackWeights = { ...s.stackWeights, m1: stack([5, 10, 15, 20], 5000) } }, 5000); server = clone(A)
  B = clone(server)
  B = W.change(B, (s, L) => { L.switchGym(s, 'g1', 6000) }, 6000); server = clone(B)
  B = W.change(B, (s, L) => { L.switchGym(s, 'g0', 7000) }, 7000); server = clone(B)
  C = W.change(C, s => { s.stackWeights = { ...s.stackWeights, m2: stack([8, 16], 8000) } }, 8000)
  // this time the device that merges is not the stale one: C pushes blind? No: C gets the 409 and merges. Then A, idle, pulls.
  C = W.merge(C, server); server = clone(C)
  A = clone(server); A = W.idle(A, 9000)
  return { m1: gym(A, 'g0').stackWeights.m1.weights, m2: gym(A, 'g0').stackWeights.m2.weights }
}
it('R5 the edit and the round trip on different devices', () => {
  const m = r5('main'), h = r5('head')
  say('R5 main: g0.m1 =', J(m.m1), 'g0.m2 =', J(m.m2))
  say('R5 head: g0.m1 =', J(h.m1), 'g0.m2 =', J(h.m2))
  expect(J(h.m1)).toBe(J(m.m1))
})

// R6: as R1, and the stale device is on 1.4.3 (it edits the top-level list only). No round trip is needed for
// the 1.4.3 device to have an old copy; the round trip is what makes HEAD drop the newer m1.
function r6(name) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.stackWeights = { m1: stack([5, 10], t), m2: stack([7, 14], t) } }, g1: (S, t) => { S.stackWeights = { m1: stack([50], t) } } })
  let server = clone(base), A = clone(base), C = clone(base)
  A = W.change(A, s => { s.stackWeights = { ...s.stackWeights, m1: stack([5, 10, 15, 20], 5000) } }, 5000); server = clone(A)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g1', 6000) }, 6000); server = clone(A)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g0', 7000) }, 7000); server = clone(A)
  C = W.change(C, s => { s.stackWeights = { ...s.stackWeights, m2: stack([8, 16], 8000) } }, 8000, 'v143')
  C = W.merge(C, server, 'v143'); server = clone(C)
  A = clone(server); A = W.idle(A, 9000); server = clone(A)
  return { m1: gym(A, 'g0').stackWeights.m1.weights, m1top: A.stackWeights.m1.weights, m2: gym(A, 'g0').stackWeights.m2.weights }
}
it('R6 the stale device is a 1.4.3 app', () => {
  const m = r6('main'), h = r6('head')
  say('R6 main: g0.m1 =', J(m.m1), 'top.m1 =', J(m.m1top), 'g0.m2 =', J(m.m2))
  say('R6 head: g0.m1 =', J(h.m1), 'top.m1 =', J(h.m1top), 'g0.m2 =', J(h.m2))
  expect(J(h.m1)).toBe(J(m.m1))
})
