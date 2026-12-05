// @vitest-environment happy-dom
// R1: an edit of machine m1's stack at the home gym, a round trip to the other gym and back (nothing
// stale about either switch), and a third device that never saw any of it sets ANOTHER machine's
// stack at home. main keeps the m1 edit (the top-level copy heals the gym's own); HEAD takes the
// top-level m1 for "loaded" and hands the gym the third device's old copy.
import { it, expect } from 'vitest'
import { world, startAt, stack, gym, show, clone } from './zz-r3-util.js'
const say = (...a) => console.log(...a)
function run(name, variant) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.stackWeights = { m1: stack([5, 10], t), m2: stack([7, 14], t) }; S.plates = { kg: { 20: 2, _ts: t }, lb: { 45: 2, _ts: t } } }, g1: (S, t) => { S.stackWeights = { m1: stack([50], t) } } })
  let server = clone(base), A = clone(base), C = clone(base)
  // A edits at g0, goes to g1, comes back to g0. Synced after each step: nothing stale.
  if (variant === 'stack') A = W.change(A, s => { s.stackWeights = { ...s.stackWeights, m1: stack([5, 10, 15, 20], 5000) } }, 5000)
  else A = W.change(A, s => { s.plates = { ...s.plates, kg: { 25: 4, _ts: 5000 } } }, 5000)
  server = clone(A)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g1', 6000) }, 6000); server = clone(A)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g0', 7000) }, 7000); server = clone(A)
  // C, at g0 all along and offline since the start, edits another machine (another unit). Then it syncs.
  if (variant === 'stack') C = W.change(C, s => { s.stackWeights = { ...s.stackWeights, m2: stack([8, 16], 8000) } }, 8000)
  else C = W.change(C, s => { s.plates = { ...s.plates, lb: { 35: 2, _ts: 8000 } } }, 8000)
  C = W.merge(C, server); server = clone(C)
  C = W.idle(C, 9000); server = clone(C)
  A = clone(server)
  const g = gym(A, 'g0')
  return variant === 'stack' ? { edited: g.stackWeights.m1.weights, top: A.stackWeights.m1.weights, other: g.stackWeights.m2.weights, S: A }
    : { edited: g.plates.kg, top: A.plates.kg, other: g.plates.lb, S: A }
}
for (const v of ['stack', 'plates']) it('R1 ' + v + ': round trip, then another device edits another key at the same gym', () => {
  const m = run('main', v), h = run('head', v)
  say(`R1 ${v} main: g0 edited key =`, JSON.stringify(m.edited), 'top =', JSON.stringify(m.top), 'other key =', JSON.stringify(m.other))
  say(`R1 ${v} head: g0 edited key =`, JSON.stringify(h.edited), 'top =', JSON.stringify(h.top), 'other key =', JSON.stringify(h.other))
  say(`R1 ${v} head state:`, show(h.S))
  expect(JSON.stringify(h.edited)).toBe(JSON.stringify(m.edited))
})
