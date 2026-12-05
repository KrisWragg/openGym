// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, say } from './zz-h.js'
const kg = S => JSON.stringify(S.dumbbells?.kg?.weights), lb = S => JSON.stringify(S.dumbbells?.lb?.weights)
const ownOf = (S, id) => S.equipProfiles.find(p => p.id === id).dumbbells
// R10: every device on this fix. Home has a pound list that Big gym does not have (a one-sided key).
// d1 edits Big gym's kg list (unsent). d2 switched to Big gym before pulling and sends (the issue's case).
// d0 sits at Home, doing nothing about equipment, and merges d2's push first; then d1 syncs.
for (const world of ['main', 'head']) it('R10 ' + world, () => {
  const w = W(world)
  let base = w.agreed()
  base = w.change(base, s => { s.dumbbells = { ...s.dumbbells, lb: { weights: [10, 20], _ts: 3000 } } }, 3000)   // Home-only lb list
  let d1 = w.change(base, (s, l) => { l.switchGym(s, 'big', 5010) }, 5010)
  d1 = w.change(d1, s => { s.dumbbells = { ...s.dumbbells, kg: { weights: [10, 20, 30, 40], _ts: 5020 } } }, 5020)   // the edit
  d1 = w.change(d1, (s, l) => { l.switchGym(s, 'home', 5040) }, 5040)
  d1 = w.change(d1, (s, l) => { l.switchGym(s, 'big', 5050) }, 5050)
  const d2 = w.change(base, (s, l) => { l.switchGym(s, 'big', 5030) }, 5030)                                        // stale switch
  const server = d2
  let d0 = w.change(base, s => { s.restSec = 61 }, 5040)
  d0 = w.sync(d0, server, undefined, 5100)                         // d0 merges d2's push, sends it
  const m = w.sync(d1, d0, undefined, 5200)                         // d1 syncs
  const m2 = w.sync(d0, d1, undefined, 5200)
  say(`[R10 ${world}] d0 merged: top kg=${kg(d0)} lb=${lb(d0)} big.own kg=${JSON.stringify(ownOf(d0, 'big').kg?.weights)} lb=${JSON.stringify(ownOf(d0, 'big').lb?.weights)}\n   [R10 ${world}] d1 syncs: top kg=${kg(m)} big.own kg=${JSON.stringify(ownOf(m, 'big').kg?.weights)} | other order: top kg=${kg(m2)} big.own kg=${JSON.stringify(ownOf(m2, 'big').kg?.weights)}   (d1's edit is [10,20,30,40])`)
})
