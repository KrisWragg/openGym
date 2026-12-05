// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, view, say, clone } from './zz-h.js'
import { DEF } from '../store/useStore.js'
import { stampChange } from './sync-merge.js'
// R2: 1.4.3 phone edits the lists, THEN (in real time) the desktop updates and makes its first change, then the phone moves the profile.
for (const world of ['main', 'head']) it('R2 ' + world, () => {
  const w = W(world)
  const start = { ...clone(DEF), unit: 'kg', _ts: 100, restSec: 60, equipProfiles: [
    { id: 'home', name: 'Home gym', equipment: ['dumbbell'], accV: 2, _ts: 10 },
    { id: 'big', name: 'Big gym', equipment: ['dumbbell'], accV: 2, _ts: 11 },
  ], activeEquipId: 'home', dumbbells: { kg: { weights: [5, 10, 15, 20], _ts: 51 } } }
  start._ts = stampChange(null, start, 1000)
  // desktop (this fix / main) and phone (1.4.3) both start from the same unmigrated copy
  let P = w.oldChange(start, s => { s.dumbbells = { ...s.dumbbells, kg: { weights: [5, 10, 15, 20, 25], _ts: 5010 } } }, 5010)   // phone: edit AT HOME
  let A = w.change(start, s => { s.restSec = 61 }, 5020)                                                                           // desktop's first change after the update
  const server = A                                                                                                                  // desktop pushes
  P = w.oldChange(P, s => { s.activeEquipId = 'big' }, 5030)                                                                         // phone moves the profile to Big gym
  const m = w.sync(P, server)                                                                                                       // phone merges, pushes
  let A2 = w.sync(A, m)                                                                                                             // desktop pulls
  A2 = w.change(A2, s => { s.restSec = 62 }, 6000)                                                                                  // any later change on the desktop
  say(`[R2 ${world}] phone merged: ${view(m)} | desktop after pull+change: ${view(A2)}   (expected: home.kg=[5,10,15,20,25], big.kg=[5,10,15,20])`)
})
