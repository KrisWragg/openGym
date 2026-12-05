// @vitest-environment happy-dom
/* A gym switch is not an edit of the gym's lists (#1723). Switching stamps the working copy with
   the time of the switch (lib/gym-inventory.js load), and on a device that had not synced yet that
   stamp carried an older copy of the list over the edit another device made at that gym. An entry
   now says when its content was edited and at which gym (lib/gym-marker.js), and where two entries
   both say so, that decides. */
import { describe, expect, it } from 'vitest'
import { DEF } from '../store/useStore.js'
import { syncGymInventory, switchGym, copyInventory } from './gym-inventory.js'
import { marked, known, foreign, editedAt, under, seeded, adopted, mergeGymLists, markRestored } from './gym-marker.js'
import { mergeStates, stampChange, stampRestore, stampReplace, highestStamp, keepReset } from './sync-merge.js'

const clone = o => JSON.parse(JSON.stringify(o))
const gym = (S, id) => S.equipProfiles.find(p => p.id === id)
// One change the way the store makes it (useStore update): mutate, settle the gyms, stamp.
const change = (prev, fn, wall) => { const S = clone(prev), now = Math.max(wall, highestStamp(prev) + 1); fn(S); syncGymInventory(S, prev, now); S._ts = stampChange(prev, S, now); return S }
// A change by an app from before the marker (1.4.4 to 1.4.6): the same, and the entries it stamps
// carry no marker in force.
const oldChange = (prev, fn, now) => { const S = change(prev, fn, now); for (const k of ['plates', 'dumbbells', 'stackWeights']) for (const e of Object.values(S[k] || {})) delete e._l; for (const p of S.equipProfiles) for (const k of ['plates', 'dumbbells', 'stackWeights']) for (const e of Object.values(p[k] || {})) delete e._l; return S }
// A change that has nothing to do with the gyms.
const idle = (S, now) => change(S, s => { s.restSec = (s.restSec || 60) + 1 }, now)
const sync = (mine, theirs) => Object.assign(clone(DEF), mergeStates(mine, theirs))

// Each list with its own stamp: how a screen writes one entry of it at `ts`, and how to read it back.
const KINDS = {
  dumbbells: {
    set: (S, v, ts, key = 'kg') => { S.dumbbells = { ...S.dumbbells, [key]: { weights: v, _ts: ts } } },
    get: (inv, key = 'kg') => inv.dumbbells?.[key]?.weights,
    other: 'lb', home: [5, 10, 15, 20], big: [10, 20, 30], more: [10, 20, 30, 40], side: [15, 25],
  },
  plates: {
    set: (S, v, ts, key = 'kg') => { S.plates = { ...S.plates, [key]: { ...v, _ts: ts } } },
    get: (inv, key = 'kg') => { const e = inv.plates?.[key]; if (!e) return undefined; const { _ts, _l, ...counts } = e; return counts },
    other: 'lb', home: { 20: 2, 10: 2 }, big: { 20: 4, 10: 2 }, more: { 25: 2, 20: 4, 10: 2 }, side: { 45: 2 },
  },
  stackWeights: {
    set: (S, v, ts, key = 'm1') => { S.stackWeights = { ...S.stackWeights, [key]: { unit: 'kg', weights: v, _ts: ts } } },
    get: (inv, key = 'm1') => inv.stackWeights?.[key]?.weights,
    other: 'm2', home: [5, 10], big: [10, 20, 30], more: [10, 20, 30, 40], side: [7, 14],
  },
}
const entry = (inv, kind, key) => inv[kind]?.[key ?? (kind === 'stackWeights' ? 'm1' : 'kg')]

// Both devices agree: Home gym is active, Big gym holds its own list (edited there at 2001).
function agreed(K) {
  const start = { ...clone(DEF), unit: 'kg', _ts: 100, equipProfiles: [
    { id: 'home', name: 'Home gym', equipment: ['dumbbell'], accV: 2, _ts: 10 },
    { id: 'big', name: 'Big gym', equipment: ['dumbbell'], accV: 2, _ts: 11 },
  ], activeEquipId: 'home' }
  K.set(start, K.home, 51)
  let S = syncGymInventory(start, null, 1000)
  S._ts = stampChange(null, S, 1000)
  S = change(S, s => { switchGym(s, 'big', 2000) }, 2000)
  S = change(S, s => { K.set(s, K.big, 2001) }, 2001)
  return change(S, s => { switchGym(s, 'home', 2100) }, 2100)
}

describe.each(Object.keys(KINDS))('a gym switch on a device that has not synced: %s', kind => {
  const K = KINDS[kind]
  const top = (S, key) => K.get(S, key), at = (S, id, key) => K.get(gym(S, id), key)
  // Device B goes to Big gym, edits the list at 3001 and syncs: the server has it.
  const edited = base => {
    let B = change(base, s => { switchGym(s, 'big', 3000) }, 3000)
    return change(B, s => { K.set(s, K.more, 3001) }, 3001)
  }

  it('keeps the list the other device edited at that gym, in the working copy and in the gym', () => {
    const base = agreed(K), server = edited(base)
    // Device A has not pulled; it switches to Big gym later and syncs.
    const A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    expect(top(A)).toEqual(K.big)
    const merged = sync(A, server)
    expect(top(merged)).toEqual(K.more)
    expect(at(merged, 'big')).toEqual(K.more)
    expect(at(merged, 'home')).toEqual(K.home)
  })

  it('whichever of the two the merge calls the newer copy', () => {
    const base = agreed(K), server = edited(base)
    const A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    for (const merged of [sync(A, server), sync(server, A)]) {
      expect(top(merged)).toEqual(K.more)
      expect(at(merged, 'big')).toEqual(K.more)
    }
  })

  it('still does after changes that have nothing to do with the gym, and after the other device pulls', () => {
    const base = agreed(K), server = edited(base)
    let A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    A = idle(A, 4100)
    let merged = idle(sync(A, server), 4200)
    merged = idle(merged, 4300)
    expect(top(merged)).toEqual(K.more)
    expect(at(merged, 'big')).toEqual(K.more)
    // B, with nothing of its own to send, takes that copy and makes a change of its own.
    const B = idle(clone(merged), 4400)
    expect(top(B)).toEqual(K.more)
    expect(at(B, 'big')).toEqual(K.more)
  })

  it('a round trip away and back is not an edit either: an entry edited before it and one edited elsewhere after it both stay', () => {
    const base = agreed(K)
    // A edits Home gym's list, goes to Big gym and comes back, syncing as it goes.
    let A = change(base, s => { K.set(s, K.more, 5000) }, 5000)
    A = change(A, s => { switchGym(s, 'big', 6000) }, 6000)
    A = change(A, s => { switchGym(s, 'home', 7000) }, 7000)
    // C, at Home gym all along and offline, edits another entry of that list.
    const C = change(base, s => { K.set(s, K.side, 8000, K.other) }, 8000)
    for (const merged of [idle(sync(C, A), 9000), idle(sync(A, C), 9000)]) {
      expect(top(merged)).toEqual(K.more)
      expect(at(merged, 'home')).toEqual(K.more)
      expect(top(merged, K.other)).toEqual(K.side)
      expect(at(merged, 'home', K.other)).toEqual(K.side)
    }
  })

  it('the newer edit wins when both devices edited the gym, the stale switch being the later stamp', () => {
    const base = agreed(K), server = edited(base)
    // A edited Big gym's list earlier (2500, before B's 3001), then left; it comes back unsynced.
    let A = change(base, s => { switchGym(s, 'big', 2400) }, 2400)
    A = change(A, s => { K.set(s, K.side, 2500) }, 2500)
    A = change(A, s => { switchGym(s, 'home', 2600) }, 2600)
    A = change(A, s => { switchGym(s, 'big', 4000) }, 4000)
    const merged = idle(sync(A, server), 4100)
    expect(top(merged)).toEqual(K.more)
    expect(at(merged, 'big')).toEqual(K.more)
  })

  it('a device at another gym does not put its list into this gym', () => {
    const base = agreed(K)
    // A stays at Home gym and edits there; B is at Big gym. B's switch is the later one, so the
    // merged copy is at Big gym, with A's entry of Home gym in the working copy by its stamp.
    const A = change(base, s => { K.set(s, K.more, 3500) }, 3500)
    const B = change(base, s => { switchGym(s, 'big', 3000) }, 3000)
    const B2 = idle(B, 3600)
    const merged = idle(sync(B2, A), 3700)
    expect(merged.activeEquipId).toBe('big')
    expect(top(merged)).toEqual(K.big)
    expect(at(merged, 'big')).toEqual(K.big)
    expect(at(merged, 'home')).toEqual(K.more)
  })

  it('loading stamps the entry with the switch and keeps its edit time and gym', () => {
    const base = agreed(K)
    const A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    const e = entry(A, kind)
    expect(e._ts).toBe(4000)
    expect(known(e, 'big')).toBe(true)
    expect(editedAt(e)).toBe(2001)
    expect(entry(gym(A, 'big'), kind)).toEqual(e)
    // An edit says now, at the gym in use.
    const E = change(A, s => { K.set(s, K.more, 4500) }, 4500)
    expect(entry(E, kind)._l).toEqual([4500, 4500, 'big'])
    expect(entry(gym(E, 'big'), kind)).toEqual(entry(E, kind))
  })

  it('an entry stamped by an app that knows no marker is read by its stamp, as before', () => {
    const base = agreed(K)
    // An older app edits Big gym's list at 3001; its entry carries no marker in force.
    let B = change(base, s => { switchGym(s, 'big', 3000) }, 3000)
    B = oldChange(B, s => { K.set(s, K.more, 3001) }, 3001)
    expect(marked(entry(B, kind))).toBe(false)
    // This device edits the same entry later: the later stamp wins, as it always did.
    let A = change(base, s => { switchGym(s, 'big', 3500) }, 3500)
    A = change(A, s => { K.set(s, K.side, 3600) }, 3600)
    const merged = idle(sync(A, B), 3700)
    expect(top(merged)).toEqual(K.side)
    expect(at(merged, 'big')).toEqual(K.side)
  })

  it('settling twice changes nothing, and a list is not rewritten for the order of its keys', () => {
    const base = agreed(K), server = edited(base)
    const A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    const merged = idle(sync(A, server), 4100)
    const again = clone(merged)
    syncGymInventory(again, null, 4200)
    expect(again).toEqual(merged)
    // The same entries in another order (a merge lists the keys its own way).
    const turned = clone(merged)
    const zz = under({ _ts: 1 }, 1, 'big')
    turned[kind] = Object.fromEntries(Object.entries({ ...turned[kind], zz }).reverse())
    gym(turned, 'big')[kind] = { ...gym(turned, 'big')[kind], zz }
    const copy = clone(turned)
    syncGymInventory(turned, null, 4300)
    expect(JSON.stringify(turned)).toBe(JSON.stringify(copy))
  })
})

describe('the marker of a gym list entry', () => {
  it('counts only while its stamp is the entry’s own', () => {
    const e = under({ weights: [5], _ts: 10 }, 20, 'home')
    expect(e).toEqual({ weights: [5], _ts: 20, _l: [20, 10, 'home'] })
    expect(marked(e)).toBe(true)
    expect(known(e, 'home')).toBe(true)
    expect(known(e, 'big')).toBe(false)
    expect(foreign(e, 'big')).toBe(true)
    expect(foreign(e, 'home')).toBe(false)
    expect(editedAt(e)).toBe(10)
    // Stamped again by something that knows no marker: read as edited at the stamp.
    const old = { ...e, _ts: 30 }
    expect(marked(old)).toBe(false)
    expect(known(old, 'home')).toBe(false)
    expect(foreign(old, 'big')).toBe(false)
    expect(editedAt(old)).toBe(30)
    expect(editedAt({ weights: [5], _ts: 7 })).toBe(7)
    expect(editedAt(undefined)).toBe(0)
  })

  it('loaded again keeps the first edit time', () => {
    const e = under(under({ weights: [5], _ts: 10 }, 20, 'home'), 30, 'home')
    expect(e._l).toEqual([30, 10, 'home'])
  })
})

describe('a gym’s lists at a merge', () => {
  const K = KINDS.stackWeights
  const two = () => {
    const base = agreed(K)
    return change(base, s => { K.set(s, K.side, 2200, 'm2') }, 2200)
  }

  it('an entry the list that came through never had goes in when it was edited since', () => {
    const base = two()
    // One tab edits m1 at 5060; another, forked before, added m3 at 5050.
    const A = change(base, s => { K.set(s, K.more, 5060) }, 5060)
    const T = change(base, s => { K.set(s, [1, 2], 5050, 'm3') }, 5050)
    const merged = idle(sync(A, T), 5100)
    expect(K.get(gym(merged, 'home'), 'm3')).toEqual([1, 2])
    expect(K.get(gym(merged, 'home'), 'm1')).toEqual(K.more)
    expect(K.get(merged, 'm3')).toEqual([1, 2])
  })

  it('an entry a copy from another gym dropped stays out', () => {
    const base = two()
    // B has an older edit of m2 (3000) that A never saw; A then copies Big gym's stacks over Home's (4000).
    const B = change(base, s => { K.set(s, [9, 18], 3000, 'm2') }, 3000)
    const A = change(base, s => { copyInventory(s, 'big', 'stackWeights', { now: 4000 }) }, 4000)
    expect(K.get(A, 'm2')).toBeUndefined()
    const merged = sync(A, B)
    expect(K.get(gym(merged, 'home'), 'm2')).toBeUndefined()
    expect(K.get(gym(merged, 'home'), 'm1')).toEqual(K.big)
  })

  it('a merge with a preferred side (sign-in, a restore) is left as it was', () => {
    const base = two()
    const server = change(change(base, s => { switchGym(s, 'big', 3000) }, 3000), s => { K.set(s, K.more, 3001) }, 3001)
    const A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    const merged = mergeStates(A, server, { prefer: 'a' })
    expect(K.get(merged)).toEqual(K.big)
    expect(K.get(gym(merged, 'big'))).toEqual(K.big)
  })

  it('without gyms, or with a copy that has none, nothing is done', () => {
    const out = { stackWeights: { m1: { weights: [1], _ts: 5 } } }
    expect(mergeGymLists(clone(out), {}, {})).toEqual(out)
    const base = two()
    const merged = mergeStates(base, { ...clone(DEF), _ts: 50 })
    expect(K.get(gym(merged, 'home'))).toEqual(K.home)
  })
})

describe('giving the working copy back at a switch', () => {
  const K = KINDS.dumbbells

  it('does not hand a list loaded stale back over the gym’s newer one', () => {
    const base = agreed(K)
    const server = change(change(base, s => { switchGym(s, 'big', 3000) }, 3000), s => { K.set(s, K.more, 3001) }, 3001)
    const A = change(base, s => { switchGym(s, 'big', 4000) }, 4000)
    // A syncs and leaves Big gym at once, before any change settled the two copies.
    const merged = sync(server, A)
    const left = change(merged, s => { switchGym(s, 'home', 4100) }, 4100)
    expect(K.get(gym(left, 'big'))).toEqual(K.more)
    expect(K.get(left)).toEqual(K.home)
  })

  it('takes an edit made in the same change as the switch', () => {
    const base = agreed(K)
    const A = change(base, s => { K.set(s, K.side, 4000); switchGym(s, 'big', 4000) }, 4000)
    expect(K.get(gym(A, 'home'))).toEqual(K.side)
    expect(K.get(A)).toEqual(K.big)
  })
})

describe('a gym’s first lists are not an edit of it', () => {
  const K = KINDS.dumbbells
  // Two gyms from before 1.4.4: no lists of their own yet, Home gym in use.
  const fresh = () => {
    const S = { ...clone(DEF), unit: 'kg', _ts: 100, equipProfiles: [
      { id: 'home', name: 'Home gym', equipment: ['dumbbell'], accV: 2, _ts: 10 },
      { id: 'big', name: 'Big gym', equipment: ['dumbbell'], accV: 2, _ts: 11 },
    ], activeEquipId: 'home' }
    K.set(S, K.home, 51)
    S._ts = stampChange(null, S, 500)
    return S
  }

  it('says so on the entries: the gym in use takes its lists over, the other starts with them', () => {
    const S = idle(fresh(), 1000)
    const at = fresh().dumbbells.kg._ts
    expect(S.dumbbells.kg).toEqual({ weights: K.home, _ts: at, _l: [at, at, 'home'] })
    expect(gym(S, 'home').dumbbells.kg).toEqual(S.dumbbells.kg)
    // From before gyms had lists of their own, an edit was an edit of every gym: it keeps its time.
    expect(gym(S, 'big').dumbbells.kg).toEqual({ weights: K.home, _ts: at, _l: [at, at, 'big'] })
    // One loaded at another gym was never edited at this one.
    expect(seeded(under({ weights: [1], _ts: 7 }, 9, 'home'), 'big')).toEqual({ weights: [1], _ts: 9, _l: [9, 0, 'big'] })
    expect(adopted({ weights: [1], _ts: 7 }, 'home')).toEqual({ weights: [1], _ts: 7, _l: [7, 7, 'home'] })
  })

  it('a device that updates later does not put them over an edit made at either gym', () => {
    const base = fresh()
    // A updates first, edits Home gym's list, then Big gym's.
    let A = change(base, s => { K.set(s, K.more, 2000) }, 2000)
    A = change(A, s => { switchGym(s, 'big', 2100) }, 2100)
    A = change(A, s => { K.set(s, K.big, 2200) }, 2200)
    // C makes its first change after the update later still, having seen none of that.
    const C = idle(base, 3000)
    for (const merged of [sync(C, A), sync(A, C)]) {
      expect(K.get(gym(merged, 'home'))).toEqual(K.more)
      expect(K.get(gym(merged, 'big'))).toEqual(K.big)
    }
  })

  it('an entry that never had a stamp gets none from a switch', () => {
    const base = fresh()
    delete base.dumbbells.kg._ts
    let S = idle(base, 1000)
    S = change(S, s => { switchGym(s, 'big', 2000) }, 2000)
    expect(S.dumbbells.kg._ts).toBe(0)
    expect(gym(S, 'big').dumbbells.kg._ts).toBe(0)
  })
})

describe('a restore that replaces', () => {
  const K = KINDS.stackWeights
  // importBackup's replace path (useStore): the backup, stamped as chosen now.
  const restore = (cur, backup, wall) => {
    const now = Math.max(wall, highestStamp(cur) + 1, highestStamp(backup) + 1)
    const next = Object.assign(clone(DEF), clone(backup))
    stampRestore(next, [cur], now)
    stampReplace(next, [cur], now)
    next._ts = now
    return keepReset(cur, next)
  }

  it('keeps its list at the gym over an edit made before it on another device, and loses to one made after', () => {
    const base = agreed(K)
    const backup = clone(base)
    // B edits Big gym's stack after the backup was taken; everyone has it.
    let B = change(base, s => { switchGym(s, 'big', 3000) }, 3000)
    B = change(B, s => { K.set(s, K.more, 3001) }, 3001)
    // A restores the backup, then meets B's copy, which still holds the edit.
    const R = restore(clone(B), backup, 5000)
    expect(K.get(gym(R, 'big'))).toEqual(K.big)
    for (const merged of [sync(R, B), sync(B, R)]) expect(K.get(gym(merged, 'big'))).toEqual(K.big)
    // An edit made after the restore wins.
    const later = change(B, s => { K.set(s, K.side, 6000) }, 6000)
    for (const merged of [sync(R, later), sync(later, R)]) expect(K.get(gym(merged, 'big'))).toEqual(K.side)
  })

  it('marks what it stamped, and nothing else', () => {
    const S = { invGym: 'home', stackWeights: { m1: { weights: [1], _ts: 50 }, m2: { weights: [2], _ts: 9 } }, equipProfiles: [
      { id: 'home', stackWeights: { m1: { weights: [1], _ts: 7 } }, plates: { kg: { 20: 1, _ts: 7 } }, _f: { stackWeights: 50, plates: 8 } },
    ] }
    markRestored(S, 50)
    expect(S.stackWeights.m1).toEqual({ weights: [1], _ts: 50, _l: [50, 50, 'home'] })
    expect(S.stackWeights.m2).toEqual({ weights: [2], _ts: 9 })
    expect(S.equipProfiles[0].stackWeights.m1).toEqual({ weights: [1], _ts: 50, _l: [50, 50, 'home'] })
    expect(S.equipProfiles[0].plates.kg).toEqual({ 20: 1, _ts: 7 })
  })
})
