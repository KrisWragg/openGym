// Review 3 helpers: the same script against main's module (zz-gym-inventory-main.js) and HEAD's.
import { DEF } from '../store/useStore.js'
import * as NEW from './gym-inventory.js'
import * as OLD from './zz-gym-inventory-main.js'
import { mergeStates, stampChange, stampRestore, stampReplace, highestStamp, keepReset } from './sync-merge.js'
import { mergeStates as mergeMain } from './zz-sync-merge-main.js'
export const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)))
export const gym = (S, id) => (S.equipProfiles || []).find(p => p.id === id)
function freeze(o) { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze) } return o }
/** A world: 'main' or 'head'. Device kinds: 'app' (the world's module), 'v146' (main's always), 'v143' (no module). */
export function world(name) {
  const libOf = kind => (kind === 'v143' ? null : kind === 'v146' || name === 'main' ? OLD : NEW)
  const W = {
    name, NEW, OLD, libOf,
    // one change the way useStore update() makes it
    change(prev, fn, now, kind = 'app') {
      freeze(prev)
      const lib = libOf(kind)
      const S = { ...prev }
      fn(S, lib)
      for (const k of ['deleted', 'edited']) if (S[k] && typeof S[k] === 'object' && S[k] === prev[k]) S[k] = clone(S[k])
      const at = lib === NEW ? Math.max(now, highestStamp(prev) + 1) : now
      if (lib) lib.syncGymInventory(S, prev, at)
      S._ts = stampChange(prev, S, at)
      return S
    },
    // a conflict the way useStore mergeInto resolves it
    merge(local, remote, kind = 'app', opts) {
      const m = Object.assign(clone(DEF), (libOf(kind) === NEW ? mergeStates : mergeMain)(clone(local), clone(remote), opts))
      return m
    },
    // importBackup, the replace path
    replace(cur, server, backup, wall, kind = 'app') {
      const now = Math.max(wall, highestStamp(cur) + 1, highestStamp(server) + 1, highestStamp(backup) + 1)
      const next = Object.assign(clone(DEF), clone(backup))
      stampRestore(next, [cur, server], now)
      stampReplace(next, [cur, server].filter(Boolean), now)
      next._ts = now
      return keepReset(cur, clone(next))
    },
    // importBackup, "Merge them in" against the server's copy (local = this device owes changes)
    mergeIn(cur, server, backup, wall, { local = false, kind = 'app' } = {}) {
      const now = Math.max(wall, highestStamp(cur) + 1, highestStamp(server) + 1, highestStamp(backup) + 1)
      const next = Object.assign(clone(DEF), clone(backup))
      const others = local ? (libOf(kind) === NEW ? mergeStates : mergeMain)(clone(cur), clone(server)) : clone(server)
      const merged = keepReset(others, keepReset(cur, Object.assign(clone(DEF), (libOf(kind) === NEW ? mergeStates : mergeMain)(next, others, { prefer: 'a' }))))
      stampRestore(merged, [cur, server, next], now)
      merged._ts = now
      return merged
    },
    // the change that touches nothing here: main only settles the copies then
    idle(S, now, kind = 'app') { return W.change(S, s => { s.restSec = (s.restSec || 60) + 1 }, now, kind) },
  }
  return W
}
/** Gyms migrated and filled by main's module as 1.4.4 to 1.4.6 did, ending at the first. `lists` = { g0: fn(S, now), g1: fn(S, now) }. */
export function startAt(lists, ids = ['g0', 'g1']) {
  const ch = (prev, fn, now) => { const S = clone(prev); fn(S); OLD.syncGymInventory(S, prev, now); S._ts = stampChange(prev, S, now); return S }
  let S = { ...clone(DEF), unit: 'kg', _ts: 100 }
  S.equipProfiles = ids.map((id, i) => ({ id, name: id, equipment: ['dumbbell'], accV: 2, _ts: 10 + i }))
  S.activeEquipId = ids[0]
  lists[ids[0]]?.(S, 50)
  S = OLD.syncGymInventory(S, null, 1000); S._ts = stampChange(null, S, 1000)
  let t = 1100
  for (const id of [...ids.slice(1), ids[0]]) {
    S = ch(S, s => { OLD.switchGym(s, id, t) }, t); t += 10
    if (id !== ids[0] && lists[id]) { S = ch(S, s => lists[id](s, t), t); t += 10 }
  }
  return S
}
export const stack = (ws, ts) => ({ unit: 'kg', weights: ws, _ts: ts })
export const show = S => JSON.stringify({ active: S.activeEquipId, inv: S.invGym, 'ed.inv': S.edited?.invGym, 'ed.bar': S.edited?.barDefaults,
  top: { plates: S.plates, dumbbells: S.dumbbells, stackWeights: S.stackWeights, barDefaults: S.barDefaults },
  gyms: (S.equipProfiles || []).map(p => ({ id: p.id, plates: p.plates, dumbbells: p.dumbbells, stackWeights: p.stackWeights, barDefaults: p.barDefaults, _f: p._f, _ts: p._ts })) })
