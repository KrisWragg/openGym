// Two-world harness for hand-written repros: 'main' (97f0c9192's module, no settle/keep/restoreGym) and 'head'.
import { DEF } from '../store/useStore.js'
import * as NEW from './gym-inventory.js'
import * as OLD from './zz-gym-inventory-main.js'
import { mergeStates, stampChange, highestStamp } from './sync-merge.js'
import { mergeStates as mergeMain } from './zz-sync-merge-main.js'
import { appendFileSync } from 'node:fs'
export const say = m => appendFileSync(process.env.OUT || 'zz-say.txt', m + '\n')
export const clone = o => JSON.parse(JSON.stringify(o))
export const gym = (S, id) => S.equipProfiles.find(p => p.id === id)
export function W(world) {
  const L = world === 'head' ? NEW : OLD
  const change = (prev, fn, now) => { const S = clone(prev); fn(S, L); if (world === 'head') now = Math.max(now, highestStamp(prev) + 1); L.syncGymInventory(S, prev, now); S._ts = stampChange(prev, S, now); return S }
  const sync = (mine, theirs, opts, now = 0) => { const m = Object.assign(clone(DEF), (world === 'head' ? mergeStates : mergeMain)(mine, theirs, opts)); return m }
  const oldChange = (prev, fn, now) => { const S = clone(prev); fn(S); S._ts = stampChange(prev, S, now); return S }
  // two gyms, home active; big holds its own lists
  const agreed = () => {
    const start = { ...clone(DEF), unit: 'kg', _ts: 100, equipProfiles: [
      { id: 'home', name: 'Home gym', equipment: ['dumbbell'], accV: 2, _ts: 10 },
      { id: 'big', name: 'Big gym', equipment: ['dumbbell'], accV: 2, _ts: 11 },
    ], activeEquipId: 'home' }
    start.dumbbells = { kg: { weights: [5, 10, 15, 20], _ts: 51 } }
    let S = OLD.syncGymInventory(start, null, 1000); S._ts = stampChange(null, S, 1000)
    S = change(S, (s, l) => { l.switchGym(s, 'big', 2000) }, 2000)
    S = change(S, s => { s.dumbbells = { ...s.dumbbells, kg: { weights: [10, 20, 30], _ts: 2001 } } }, 2001)
    S = change(S, (s, l) => { l.switchGym(s, 'home', 2100) }, 2100)
    return S
  }
  return { L, change, sync, oldChange, agreed, world }
}
export const dbk = S => JSON.stringify(S.dumbbells?.kg?.weights)
export const view = S => `act=${S.activeEquipId} inv=${S.invGym} top.kg=${dbk(S)} | ` + S.equipProfiles.map(p => `${p.id}.kg=${JSON.stringify(p.dumbbells?.kg?.weights)}`).join(' ')
