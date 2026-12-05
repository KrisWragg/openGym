// @vitest-environment happy-dom
// Review 3: the update from 1.4.3 and the "naming" branch of keepGymStamps.
import { it, expect } from 'vitest'
import { DEF } from '../store/useStore.js'
import { stampChange } from './sync-merge.js'
import { world, gym, clone } from './zz-r3-util.js'
const say = (...a) => console.log(...a)
const J = JSON.stringify
const bareOf = e => { if (!e || typeof e !== 'object') return e; const { _ts, _l, ...r } = e; return r }

// R9: two gyms from 1.4.3 (no lists of their own). A updates first, gives the big gym (g1) its own
// plates. C stays on 1.4.3, offline, edits the plates (at g0, the gym it is at), then updates and syncs.
// The migration on C hands EVERY gym C's top-level list; HEAD stamps that copy with the list's last
// edit (2000), main with the time of the first change. g1's own list was set at 1100.
function r9(name) {
  const W = world(name)
  let base = { ...clone(DEF), unit: 'kg', _ts: 100, plates: { kg: { 20: 2, _ts: 50 } }, dumbbells: { kg: { weights: [5, 10], _ts: 50 } } }
  base.equipProfiles = ['g0', 'g1'].map((id, i) => ({ id, name: id, equipment: ['dumbbell'], accV: 2, _ts: 10 + i }))
  base.activeEquipId = 'g0'
  base._ts = stampChange(null, base, 500)
  let server = clone(base), A = clone(base), C = clone(base)
  A = W.idle(A, 1000)                                                   // A's first change after the update: the migration
  A = W.change(A, (s, L) => { L.switchGym(s, 'g1', 1050) }, 1050)
  A = W.change(A, s => { s.plates = { ...s.plates, kg: { 25: 8, 10: 4, _ts: 1100 } } }, 1100)   // the big gym's plates
  A = W.change(A, s => { s.dumbbells = { ...s.dumbbells, kg: { weights: [10, 20, 30, 40], _ts: 1150 } } }, 1150)   // and its dumbbells
  A = W.change(A, (s, L) => { L.switchGym(s, 'g0', 1200) }, 1200); server = clone(A)
  C = W.change(C, s => { s.plates = { ...s.plates, kg: { 20: 2, 5: 2, _ts: 2000 } } }, 2000, 'v143')   // on 1.4.3, at home
  C = W.idle(C, 3000)                                                   // C updated: its first change
  C = W.merge(C, server); server = clone(C)
  C = W.idle(C, 4000); server = clone(C)
  return { g1plates: bareOf(gym(server, 'g1').plates.kg), g1dumbbells: gym(server, 'g1').dumbbells.kg.weights, g0plates: bareOf(gym(server, 'g0').plates.kg), f: gym(server, 'g1')._f }
}
it('R9 a 1.4.3 device edits a list offline, then updates: the other gym', () => {
  const m = r9('main'), h = r9('head')
  say('R9 main: g1.plates.kg =', J(m.g1plates), '(set to {"10":4,"25":8} at g1)  g1.dumbbells.kg =', J(m.g1dumbbells), '(set to [10,20,30,40])  g0.plates.kg =', J(m.g0plates))
  say('R9 head: g1.plates.kg =', J(h.g1plates), '(set to {"10":4,"25":8} at g1)  g1.dumbbells.kg =', J(h.g1dumbbells), '(set to [10,20,30,40])  g0.plates.kg =', J(h.g0plates), ' g1._f =', J(h.f))
  expect(J(h.g1plates)).toBe(J({ 10: 4, 25: 8 }))
})

// R8: the active gym was deleted on this device while another device added one; nothing is active,
// one gym exists. Picking it loads its lists (stamped now), but keepGymStamps takes the pick for a
// "naming" (nothing was active before) and strips the stamp of the switch. If this device had not
// yet pulled an edit of that gym, the loaded lists count as edits made now.
function r8(name) {
  const W = world(name)
  let base = { ...clone(DEF), unit: 'kg', _ts: 100, plates: { kg: { 20: 2, _ts: 50 } } }
  base.equipProfiles = [{ id: 'g0', name: 'g0', equipment: ['dumbbell'], accV: 2, _ts: 10 }, { id: 'g1', name: 'g1', equipment: ['dumbbell'], accV: 2, _ts: 11 }]
  base.activeEquipId = 'g0'
  base._ts = stampChange(null, base, 500)
  base = W.idle(base, 1000)
  let server = clone(base), A = clone(base), B = clone(base)
  // B deletes g0, the gym it is at, the way Settings does when no other gym is left to go to… here one is,
  // so reach "nothing active" the other way: B's copy has the active gym removed by a merge.
  B = W.change(B, s => { s.equipProfiles = s.equipProfiles.filter(p => p.id !== 'g0'); s.activeEquipId = null; delete s.invGym }, 2000)
  const mid = { act: B.activeEquipId, inv: B.invGym }
  // A, meanwhile, at g1, edits its plates and syncs
  A = W.change(A, (s, L) => { L.switchGym(s, 'g1', 2100) }, 2100)
  A = W.change(A, s => { s.plates = { ...s.plates, kg: { 25: 8, _ts: 2200 } } }, 2200); server = clone(A)
  // B picks g1 before it syncs
  B = W.change(B, (s, L) => { L.switchGym(s, 'g1', 3000) }, 3000)
  const afterPick = { 'ed.inv': B.edited?.invGym, top: B.plates.kg, f: gym(B, 'g1')._f }
  B = W.merge(B, server); server = clone(B)
  B = W.idle(B, 4000)
  return { mid, afterPick, g1: bareOf(gym(B, 'g1').plates.kg), top: bareOf(B.plates.kg) }
}
it('R8 picking a gym when none was active', () => {
  const m = r8('main'), h = r8('head')
  say('R8 main:', J(m))
  say('R8 head:', J(h))
  expect(J(h.g1)).toBe(J({ 25: 8 }))
})
