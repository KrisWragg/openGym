// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, view, say, clone } from './zz-h.js'
import { mergeStates, stampRestore, stampReplace, highestStamp, keepReset } from './sync-merge.js'
import { DEF } from '../store/useStore.js'
const set = (S, w, ts) => { S.dumbbells = { ...S.dumbbells, kg: { weights: w, _ts: ts } } }
// R5: a backup taken while the lists were still those of another gym than the active one (an older app moved the profile).
for (const world of ['main', 'head']) it('R5 ' + world, () => {
  const w = W(world)
  const base = w.agreed()                                              // home active, home list [5,10,15,20], big own [10,20,30]
  const backup = w.oldChange(base, s => { s.activeEquipId = 'big' }, 6000)   // an older app moved the profile: lists are still home's
  // this device: at Big gym since, edited Big's list at 7000
  let here = w.change(base, (s, l) => { l.switchGym(s, 'big', 6500) }, 6500)
  here = w.change(here, s => set(s, [10, 20, 30, 99], 7000), 7000)
  const now = Math.max(8000, highestStamp(here) + 1, highestStamp(backup) + 1)
  // replace
  const next = Object.assign(clone(DEF), clone(backup))
  stampRestore(next, [here], now); stampReplace(next, [here], now)
  next._ts = now
  const after = w.change(next, s => { s.restSec = 61 }, now + 10)    // the next change loads Big gym
  say(`[R5 ${world}] replace: ${view(next)} -> next change: ${view(after)}   (expect home=[5,10,15,20] big=[10,20,30])`)
})
