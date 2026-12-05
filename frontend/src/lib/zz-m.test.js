// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { DEF } from '../store/useStore.js'
import { syncGymInventory, switchGym } from './gym-inventory.js'
import { barsOf, gymBarsSaid, gymBarsAt } from './gym-marker.js'
import { mergeStates, stampChange, highestStamp } from './sync-merge.js'
const clone = o => JSON.parse(JSON.stringify(o))
const gym = (S, id) => S.equipProfiles.find(p => p.id === id)
const change = (prev, fn, wall) => { const S = clone(prev), now = Math.max(wall, highestStamp(prev) + 1); fn(S); syncGymInventory(S, prev, now); S._ts = stampChange(prev, S, now); return S }
const idle = (S, now) => change(S, s => { s.restSec = (s.restSec || 60) + 1 }, now)
const sync = (mine, theirs) => Object.assign(clone(DEF), mergeStates(mine, theirs))
const bars = w => ({ kg: { barbell: w } })
const top = S => S.barDefaults, at = (S, id) => gym(S, id).barDefaults
const agreedBars = () => {
  const start = { ...clone(DEF), unit: 'kg', _ts: 100, barDefaults: bars(15), equipProfiles: [
    { id: 'home', name: 'Home gym', equipment: ['barbell'], accV: 2, _ts: 10 },
    { id: 'big', name: 'Big gym', equipment: ['barbell'], accV: 2, _ts: 11 },
  ], activeEquipId: 'home' }
  let S = syncGymInventory(start, null, 1000)
  S._ts = stampChange(null, S, 1000)
  S = change(S, s => { switchGym(s, 'big', 2000) }, 2000)
  S = change(S, s => { s.barDefaults = bars(20) }, 2001)
  return change(S, s => { switchGym(s, 'home', 2100) }, 2100)
}
const atBig = () => change(agreedBars(), s => { switchGym(s, 'big', 4000) }, 4000)
const putTop = (S, v, ts, when, gid) => { S.barDefaults = v; S.edited = { ...S.edited, barDefaults: ts, barsAt: ts }; S.barsAt = [ts, when, gid]; return S }
const putGym = (S, id, v, ts, when) => { const g = gym(S, id); g.barDefaults = v; g._f = { ...g._f, barDefaults: ts, barsAt: ts }; if (when == null) delete g.barsAt; else g.barsAt = [ts, when]; return S }

describe('mutants', () => {
  it('G30', () => {
    const base = agreedBars()
    const X = putGym(clone(base), 'big', bars(20), 3500, null)
    const Y = putGym(clone(base), 'big', bars(25), 3001, 5000)
    for (const merged of [sync(X, Y), sync(Y, X)]) expect(at(merged, 'big')).toEqual(bars(20))
  })
  it('G34', () => {
    const base = agreedBars()
    const X = putGym(clone(base), 'big', bars(25), 3500, 2001)
    const Y = putGym(clone(base), 'big', bars(25), 3001, 3001)
    const Z = putGym(clone(base), 'big', bars(22), 2500, 2500)
    const outs = [sync(sync(X, Y), Z), sync(Z, sync(Y, X)), sync(X, sync(Y, Z)), sync(sync(X, sync(Y, Z)), Z)]
    console.log(outs.map(m => JSON.stringify([at(m, 'big'), gym(m, 'big').barsAt])))
    for (const merged of outs) expect(at(merged, 'big')).toEqual(bars(25))
  })
  it('G43', () => {
    // top at big holds home's bars (a device at home synced them in), the same as big's own
    const A = putTop(clone(atBig()), bars(20), 4500, 4400, 'home')
    const m1 = sync(A, clone(A))
    console.log(JSON.stringify([m1.barsAt, m1.edited.barDefaults, gym(m1, 'big').barsAt, gym(m1,'big')._f]))
    expect(barsOf(m1)).toEqual({ at: 4400, gym: 'home' })
    // an older app then writes big's bars
    const Y = putGym(clone(m1), 'big', bars(25), 4200, null)
    for (const merged of [idle(sync(m1, Y), 6000), idle(sync(Y, m1), 6000)]) {
      expect(at(merged, 'big')).toEqual(bars(25))
      expect(top(merged)).toEqual(bars(25))
    }
  })
  it('G29', () => {
    const base = { ...clone(DEF), unit: 'kg', _ts: 100, equipProfiles: [
      { id: 'home', name: 'Home gym', equipment: ['barbell'], accV: 2, _ts: 10 },
      { id: 'big', name: 'Big gym', equipment: ['barbell'], accV: 2, _ts: 11 },
    ], activeEquipId: 'home' }
    delete base.barDefaults
    const C = idle(base, 3000)
    console.log(JSON.stringify(C.equipProfiles.map(p => [p.barDefaults, p.barsAt, p._f])), JSON.stringify([C.barsAt, C.edited]))
    expect(gymBarsSaid(gym(C, 'big'))).toBe(true)
    expect(gymBarsAt(gym(C, 'big'))).toBe(0)
  })
})
