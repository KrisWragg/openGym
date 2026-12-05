// @vitest-environment happy-dom
// Review 3, R4e: the settle at the merge writes an edit into the gym another device has already left.
// Both gyms have kg dumbbells (same keys). A goes to the big gym g1 and syncs, comes home (g0), not synced yet.
// C, at home and behind, edits the home dumbbells and syncs (409, merge with "g1 is active"). Then A syncs, C pulls.
import { it, expect } from 'vitest'
import { world, startAt, gym, clone } from './zz-r3-util.js'
const say = (...a) => console.log(...a)
const J = JSON.stringify
const db = (ws, t) => ({ weights: ws, _ts: t })
function run(name, extraChange) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.dumbbells = { kg: db([5, 10], t) } }, g1: (S, t) => { S.dumbbells = { kg: db([10, 20, 30, 40], t) } } })
  let server = clone(base), A = clone(base), C = clone(base)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g1', 5000) }, 5000); server = clone(A)
  A = W.change(A, (s, L) => { L.switchGym(s, 'g0', 5100) }, 5100)
  C = W.change(C, s => { s.dumbbells = { ...s.dumbbells, kg: db([5, 10, 15], 5200) } }, 5200)
  C = W.merge(C, server)
  if (extraChange) C = W.idle(C, 5250)     // on main the same happens only if C makes one more change before it hears of A's return
  server = clone(C)
  A = W.merge(A, server); server = clone(A)
  C = clone(server); C = W.idle(C, 6000); server = clone(C)
  return { g0: gym(server, 'g0').dumbbells.kg.weights, g1: gym(server, 'g1').dumbbells.kg.weights, g1f: gym(server, 'g1')._f?.dumbbells }
}
it('R4e an edit at home while another device is on its way back from the other gym', () => {
  const m = run('main'), h = run('head'), m2 = run('main', true)
  say('R4e main: g0.kg =', J(m.g0), ' g1.kg =', J(m.g1), '(was [10,20,30,40])')
  say('R4e head: g0.kg =', J(h.g0), ' g1.kg =', J(h.g1), '(was [10,20,30,40])  g1._f.dumbbells =', h.g1f)
  say('R4e main, with one more change on C before A syncs: g0.kg =', J(m2.g0), ' g1.kg =', J(m2.g1))
  expect(J(h.g1)).toBe(J(m.g1))
})
