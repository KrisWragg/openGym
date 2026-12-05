// @vitest-environment happy-dom
// Review 3, mixed fleet with a 1.4.6 app (main's module on that device in both worlds).
import { it, expect } from 'vitest'
import { world, startAt, stack, gym, clone } from './zz-r3-util.js'
const say = (...a) => console.log(...a)
const J = JSON.stringify
const db = (ws, t) => ({ weights: ws, _ts: t })

// R11: nothing stale is edited. The tablet (1.4.6) and the phone (the app under test) both pick the big gym
// g1, the tablet first and unsynced. They sync. The phone then edits g1's dumbbells and goes home (g0), synced.
// The tablet, which has not pulled since its merge, makes a change that has nothing to do with equipment, and syncs.
function r11(name) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.dumbbells = { kg: db([5, 10], t) } }, g1: (S, t) => { S.dumbbells = { kg: db([10, 20, 30], t) } } })
  let server = clone(base), phone = clone(base), tablet = clone(base)
  tablet = W.change(tablet, (s, L) => { L.switchGym(s, 'g1', 5010) }, 5010, 'v146')
  phone = W.change(phone, (s, L) => { L.switchGym(s, 'g1', 5020) }, 5020); server = clone(phone)
  tablet = W.merge(tablet, server, 'v146'); server = clone(tablet)
  const afterMerge = { top: tablet.dumbbells.kg._ts, own: gym(tablet, 'g1').dumbbells.kg._ts, f: gym(tablet, 'g1')._f?.dumbbells }
  phone = clone(server)                                                     // the phone pulls: nothing owed
  phone = W.change(phone, s => { s.dumbbells = { ...s.dumbbells, kg: db([10, 20, 30, 40, 50], 5050) } }, 5050)
  phone = W.change(phone, (s, L) => { L.switchGym(s, 'g0', 5060) }, 5060); server = clone(phone)
  tablet = W.idle(tablet, 5090, 'v146')                                     // e.g. a set logged
  const fake = gym(tablet, 'g1')._f
  tablet = W.merge(tablet, server, 'v146'); server = clone(tablet)
  phone = clone(server); phone = W.idle(phone, 6000)
  return { afterMerge, fake, g1: gym(phone, 'g1').dumbbells.kg.weights }
}
it('R11 phone on the new app, tablet on 1.4.6, both pick the same gym', () => {
  const m = r11('main'), h = r11('head')
  say('R11 main: after the tablet merge: top stamp', m.afterMerge.top, 'own stamp', m.afterMerge.own, '| g1._f after the tablet\'s unrelated change', J(m.fake), '| g1.dumbbells.kg at the end', J(m.g1))
  say('R11 head: after the tablet merge: top stamp', h.afterMerge.top, 'own stamp', h.afterMerge.own, '| g1._f after the tablet\'s unrelated change', J(h.fake), '| g1.dumbbells.kg at the end', J(h.g1))
  expect(J(h.g1)).toBe(J(m.g1))
})

// R12: limit 1 with a round trip (fuzz old146 seed 76). The phone edits m1 at g1; the tablet (1.4.6) switches to
// g1 before it pulled (the known stale switch). The phone goes home and comes back to g1. Then they sync.
function r12(name) {
  const W = world(name)
  const base = startAt({ g0: (S, t) => { S.stackWeights = { m1: stack([5, 10], t) } }, g1: (S, t) => { S.stackWeights = { m1: stack([50, 60], t) } } })
  let server = clone(base), phone = clone(base), tablet = clone(base)
  phone = W.change(phone, (s, L) => { L.switchGym(s, 'g1', 5010) }, 5010)
  phone = W.change(phone, s => { s.stackWeights = { ...s.stackWeights, m1: stack([50, 60, 70], 5020) } }, 5020)
  tablet = W.change(tablet, (s, L) => { L.switchGym(s, 'g1', 5030) }, 5030, 'v146'); server = clone(tablet)
  phone = W.change(phone, (s, L) => { L.switchGym(s, 'g0', 5040) }, 5040)
  phone = W.change(phone, (s, L) => { L.switchGym(s, 'g1', 5060) }, 5060)
  phone = W.merge(phone, server); server = clone(phone)
  phone = W.idle(phone, 6000); server = clone(phone)
  return { g1: gym(server, 'g1').stackWeights.m1.weights, top: server.stackWeights.m1.weights }
}
it('R12 a 1.4.6 stale switch, and the editing device left the gym and came back', () => {
  const m = r12('main'), h = r12('head')
  say('R12 main: g1.m1 =', J(m.g1), 'top =', J(m.top))
  say('R12 head: g1.m1 =', J(h.g1), 'top =', J(h.top))
  expect(J(h.g1)).toBe(J(m.g1))
})
