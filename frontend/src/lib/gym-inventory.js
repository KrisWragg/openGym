// Equipment per gym (#808): the plates, dumbbells, bars and machine stacks of each equipment profile.
//
// An equipment profile ("Home", "Big gym", Settings → Equipment) has always said which kinds of kit
// a place has. Since 1.4.4 it also keeps that place's inventories, in the same shapes the settings
// had before (lib/plates.js, lib/dumbbells.js, lib/bar.js), as fields of the profile entry:
//
//   equipProfiles: [{ id, name, equipment, accV, plates, dumbbells, barDefaults, stackWeights, _ts, _f }]
//
// The top-level S.plates, S.dumbbells, S.barDefaults and S.stackWeights stay where they were and
// hold the ACTIVE gym's inventory: a working copy, mirrored both ways. That is the chosen path, for
// three reasons:
//   - every reader (set-row plate lines, rowLoad, dumbbell steps, warm-up ramps, progression and
//     %1RM rounding, drops, the watch's steps, the Coach's "owns no dumbbells") already reads them
//     from S and keeps doing so, so switching the gym switches all of it without touching them;
//   - an older app (1.4.3 and before) reads and edits those same fields and keeps working on the
//     gym that is active, while the other gyms' copies sit in profile fields it never touches
//     (its merge keeps an entry's unknown fields, and so does the server's, api/sync-stamps.js);
//   - the sync needs no new rule: the profile fields merge field by field like any other entry
//     field (sync-merge.js mergeEntry), the top-level ones as they always did.
//
// `S.invGym` names the profile the top-level copy belongs to. When it differs from
// `activeEquipId` (an older app switched the profile, which knows nothing of inventories), the
// copy is first given back to that profile and then the active one's is loaded. syncGymInventory
// runs on every change (useStore update) and settles the two copies:
//   - a profile without a field gets the top-level one (the migration: on update every existing
//     profile starts with exactly what you had, so nothing changes for anyone);
//   - a top-level field changed by this change goes into the active profile;
//   - otherwise (a sync brought a difference) the side edited last wins, per unit or per exercise
//     where the field carries its own `_ts`, for the bars by their edit stamps; a tie keeps the
//     top-level copy, which is what an older app edits.
// With no profile at all nothing here does anything: the top-level fields are the inventory.
import { t } from './i18n-core.js'
import { dropGrid } from './plates.js'
import { exConverted } from './ex-unit.js'
import { modeOf } from './history.js'
import { MARKED, known, editedAt, bare, sameContent, under } from './gym-marker.js'

export const INV_KEYS = ['plates', 'dumbbells', 'barDefaults', 'stackWeights']
// The fields whose entries carry their own `_ts` (per unit, per exercise).
const STAMPED = new Set(MARKED)

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
const list = v => (Array.isArray(v) ? v : [])
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const norm = v => (isMap(v) ? v : {})
// Two lists with the same entries, in whatever order: a merge lists the keys its own way
// (mergeStampedMap), and a list rewritten for its order alone would be a change to sync, every time.
const alike = (a, b) => { const ka = Object.keys(a); return ka.length === Object.keys(b).length && ka.every(k => k in b && same(a[k], b[k])) }
const stampOf = v => (isMap(v) ? Number(v._ts) || 0 : 0)

/** The equipment profiles, each one a gym. */
export const gymsOf = S => list(S?.equipProfiles).filter(p => p && p.id != null)
/** The gym whose inventory is in use: the active equipment profile, filter on or off. */
export const activeGym = S => gymsOf(S).find(p => p.id === S?.activeEquipId) || null
export const gymLabel = p => (p && String(p.name || '').trim()) || t('My gym')

// What the top-level field holds, ready to compare (absent bars = the built-in ones = {}).
const topOf = (S, k) => norm(S[k])
function setTop(S, k, v) {
  // "Your bars" absent means the built-in bars (lib/bar.js); an empty map is written as absent.
  if (k === 'barDefaults' && !Object.keys(v).length) { delete S.barDefaults; return }
  S[k] = v
}

// The same inventory as edited `now`: every entry that carries a stamp gets this one. Loading a
// gym is a choice made now, and a stale stamp would let the other gym's copy win a sync with it.
function restamp(k, v, now) {
  if (!STAMPED.has(k)) return clone(v)
  const out = {}
  for (const [key, e] of Object.entries(v)) out[key] = isMap(e) && '_ts' in e ? { ...clone(bare(e)), _ts: now } : clone(e)
  return out
}

// The same inventory as loaded `now` (#1723): the entries take the time of the switch, as they
// always did, and say when their content was really edited (lib/gym-marker.js), so that a list
// only loaded does not pass for one edited now.
function loaded(k, v, now) {
  if (!STAMPED.has(k)) return clone(v)
  const out = {}
  for (const [key, e] of Object.entries(v)) out[key] = isMap(e) && '_ts' in e ? under(e, now) : clone(e)
  return out
}

// What this change did to the working copy, said on the entries: one it stamped is edited now,
// one a switch loaded in it keeps its edit time under the change's stamp (stampChange gives every
// re-stamped entry that same time).
function mark(S, prev, now) {
  for (const k of STAMPED) {
    const top = S[k]
    if (!isMap(top)) continue
    const was = norm(prev[k])
    let next = null
    for (const [key, e] of Object.entries(top)) {
      if (!isMap(e) || e._ts == null || stampOf(e) === stampOf(was[key])) continue
      const m = known(e) ? under(e, now) : { ...clone(bare(e)), _ts: now, _l: [now, now] }
      if (!same(m, e)) (next ||= { ...top })[key] = m
    }
    if (next) S[k] = next
  }
}

// Key by key, the entry edited last; a tie keeps the top-level one.
function newerByKey(top, prof) {
  const out = { ...clone(prof), ...clone(top) }
  for (const k of Object.keys(prof)) if (k in top && stampOf(prof[k]) > stampOf(top[k])) out[k] = clone(prof[k])
  return out
}

// Entry by entry, where both copies say when theirs was edited and this change left the entry
// alone (#1723): the gym's own entry stays. A gym's entries meet on every device, edit time
// against edit time (gym-marker.js mergeGymLists), so the working copy can only differ from them
// by what a sync put into it: a list loaded stale and stamped by the switch, or an entry from the
// gym another device is at. `rest` is what the rule from before the marker makes of the two (the
// newer stamp, or the working copy after an edit) and stays for every other entry.
function settleMarked(top, own, was, now, rest) {
  for (const key of Object.keys(own)) {
    const te = top[key], oe = own[key]
    if (!(key in top) || !known(te) || !known(oe) || editedAt(te) === editedAt(oe)) continue
    if (was && !same(was[key], te)) continue
    // Both copies end up the same entry, under the stamp the working copy had (or this change's).
    rest.top[key] = under(oe, stampOf(oe) > stampOf(te) ? now : stampOf(te))
    rest.own[key] = clone(rest.top[key])
  }
  return rest
}

// What settling moved into the working copy takes this change's stamp (stampChange re-stamps
// whatever differs from before), and an entry with a marker keeps it under that stamp, in the gym's
// copy too, so the two stay one entry.
function level(S, p, prev, now) {
  for (const k of STAMPED) {
    const top = S[k]
    if (!isMap(top)) continue
    const was = norm(prev[k])
    let nt = null, no = null
    for (const [key, e] of Object.entries(top)) {
      if (!known(e) || stampOf(e) === now || stampOf(e) === stampOf(was[key])) continue
      const m = under(e, now)
      ;(nt ||= { ...top })[key] = m
      if (p && isMap(p[k]) && sameContent(p[k][key], m)) (no ||= { ...p[k] })[key] = clone(m)
    }
    if (nt) S[k] = nt
    if (no) p[k] = no
  }
}

// Settles the top-level copy with profile `p` (mutates both). `prev` is the state before this change.
function settle(S, p, prev, now) {
  for (const k of INV_KEYS) {
    const top = topOf(S, k), own = norm(p[k])
    if (alike(top, own)) continue
    const was = prev ? norm(prev[k]) : null
    const edited = !!was && !alike(was, top)
    if (STAMPED.has(k)) {
      const all = edited ? clone(top) : newerByKey(top, own)
      const m = settleMarked(top, own, edited ? was : null, now, { top: clone(all), own: clone(all) })
      if (!alike(m.own, own)) p[k] = m.own
      if (!alike(m.top, top)) setTop(S, k, m.top)
      continue
    }
    if (edited) { p[k] = clone(top); continue }
    const ts = Number(S.edited?.[k]) || 0, ps = Number(p._f?.[k]) || 0
    if (ps > ts) setTop(S, k, clone(own))
    else p[k] = clone(top)
  }
}

function load(S, p, now) {
  for (const k of INV_KEYS) {
    const v = loaded(k, norm(p[k]), now)
    p[k] = v
    setTop(S, k, clone(v))
  }
}

// States already settled, so the next change can skip the work when it touched none of this.
const settled = new WeakSet()

/**
 * Keeps the top-level inventories and the gyms' copies in step (see the top of this file), and
 * records on a running session which gym it is done at. Mutates `S`, a draft whose untouched fields
 * may still be `prev`'s own objects: it never writes into those, it replaces them. Returns S.
 */
export function syncGymInventory(S, prev = null, now = Date.now()) {
  if (!S || typeof S !== 'object') return S
  const quiet = prev && settled.has(prev) && S.equipProfiles === prev.equipProfiles && S.activeEquipId === prev.activeEquipId &&
    S.invGym === prev.invGym && INV_KEYS.every(k => S[k] === prev[k])
  if (!quiet && gymsOf(S).length) {
    const before = S.equipProfiles
    const gyms = clone(list(before))
    const real = gyms.filter(p => p && p.id != null)
    // The migration copies the lists as they were before this change: one made in it (the first
    // edit after the update) is the active gym's alone, and settle hands it over below.
    const base = prev && typeof prev === 'object' ? prev : S
    for (const p of real) for (const k of INV_KEYS) if (!(k in p)) p[k] = clone(topOf(base, k))
    const A = real.find(p => p.id === S.activeEquipId) || null
    const owner = S.invGym != null ? real.find(p => p.id === S.invGym) || null : null
    if (prev && typeof prev === 'object') mark(S, prev, now)
    if (A && S.invGym != null && S.invGym !== A.id) {
      if (owner) settle(S, owner, null, now)
      load(S, A, now)
      S.invGym = A.id
    } else if (A) {
      if (S.invGym !== A.id) S.invGym = A.id
      settle(S, A, prev, now)
    } else if (owner) {
      settle(S, owner, prev, now)
    }
    if (prev && typeof prev === 'object') level(S, real.find(p => p.id === S.invGym) || null, prev, now)
    if (!same(gyms, before)) S.equipProfiles = gyms
  }
  tagSession(S)
  settled.add(S)
  return S
}

// A live session remembers the gym it is done at (`active.gym`), and so does the workout it is
// saved as (lib/finish-workout.js): its plate lines read that gym's plates when it is edited later.
// A past workout logged after the fact, or one being edited, keeps what it had.
function tagSession(S) {
  const a = S.active
  if (!isMap(a) || a.editingWorkoutId || a.backfill || 'gym' in a) return
  const g = activeGym(S)
  if (!g) return
  S.active = { ...a, gym: { id: g.id, name: gymLabel(g) } }
}

/**
 * Makes gym `id` the active one: the current copy goes back to the gym it came from, the new gym's
 * comes in. Mutates S (inside an update). False when there is no such gym or it is active already.
 */
export function switchGym(S, id, now = Date.now()) {
  const gyms = clone(list(S.equipProfiles))
  const to = gyms.find(p => p && p.id === id)
  if (!to) return false
  const fromId = S.invGym != null ? S.invGym : S.activeEquipId
  if (fromId === id && S.activeEquipId === id) return false
  const from = gyms.find(p => p && p.id === fromId)
  if (from) for (const k of INV_KEYS) {
    const top = topOf(S, k), own = norm(from[k])
    if (same(top, own)) continue
    // The copy goes back as it is, but for an entry a sync left different from the gym's and no
    // change has settled since (settleMarked).
    const back = clone(top)
    if (STAMPED.has(k)) for (const key of Object.keys(own)) {
      if (key in top && known(top[key]) && known(own[key]) && editedAt(own[key]) !== editedAt(top[key])) back[key] = clone(own[key])
    }
    if (!same(back, own)) from[k] = back
  }
  for (const k of INV_KEYS) if (!(k in to)) to[k] = clone(topOf(S, k))
  load(S, to, now)
  S.equipProfiles = gyms
  S.activeEquipId = id
  S.invGym = id
  if (isMap(S.active) && !S.active.editingWorkoutId && !S.active.backfill) S.active = { ...S.active, gym: { id: to.id, name: gymLabel(to) } }
  return true
}

/**
 * Copies one inventory (`kind`, one of INV_KEYS) of gym `fromId` into the active one, for "Copy
 * from Home gym". With `exId`, only that exercise's machine stack. Mutates S; false when there is
 * nothing to copy.
 */
export function copyInventory(S, fromId, kind, { exId = null, now = Date.now() } = {}) {
  const from = gymsOf(S).find(p => p.id === fromId)
  if (!from || !INV_KEYS.includes(kind)) return false
  if (exId != null) {
    const e = norm(from.stackWeights)[exId]
    const next = { ...topOf(S, 'stackWeights') }
    next[exId] = isMap(e) ? { ...clone(bare(e)), _ts: now } : { _ts: now }
    S.stackWeights = next
    return true
  }
  setTop(S, kind, restamp(kind, norm(from[kind]), now))
  return true
}

/**
 * S as gym `gymId` has it: its inventories in place of the active one's. For reading only (the
 * editor of a saved workout loads plates from the gym it was done at). S itself when that is the
 * active gym, or the gym is gone.
 */
export function gymView(S, gymId) {
  if (gymId == null || gymId === S?.activeEquipId) return S
  const g = gymsOf(S).find(p => p.id === gymId)
  if (!g) return S
  const out = { ...S }
  for (const k of INV_KEYS) if (k in g) out[k] = g[k]
  return out
}

/** Whether gym `id` holds a machine stack for exercise `exId` (for the stack editor's "Copy from"). */
export const gymHasStack = (S, id, exId) => {
  const e = norm(gymsOf(S).find(p => p.id === id)?.stackWeights)[exId]
  return isMap(e) && Array.isArray(e.weights) && e.weights.length > 0
}

const tidy = w => Math.round(w * 1000) / 1000
/**
 * After a switch mid-workout: every set not done yet moved onto what the new gym has, the heaviest
 * load at or under the planned one that its plates, dumbbells or the machine's stack make (the
 * drop-set grid, lib/plates.js dropGrid). Exercises that the inventory does not touch, sets already
 * done and exercises kept in a unit of their own stay as they are. Mutates S.active (a draft's);
 * returns how many sets moved.
 */
export function reRoundOpenSets(S) {
  const a = S?.active
  if (!isMap(a) || !Array.isArray(a.entries)) return 0
  let moved = 0
  const entries = a.entries.map(e => {
    if (!e || !Array.isArray(e.sets)) return e
    const cfg = { ...(e.target || {}), id: e.id }
    if (modeOf(cfg) !== 'reps' || exConverted(S, e.id)) return e
    const grid = dropGrid(S, cfg)
    if (typeof grid !== 'function') return e
    const snap = w => {
      const v = Number(w)
      if (!(v > 0)) return w
      const n = tidy(Number(grid(v)))
      return Number.isFinite(n) && n > 0 ? n : w
    }
    let touched = false
    const sets = e.sets.map(s => {
      if (!isMap(s)) return s
      if (s.sides && isMap(s.sides.L) && isMap(s.sides.R)) {
        if (s.sides.L.done || s.sides.R.done || s.done) return s
        const L = snap(s.sides.L.w), R = snap(s.sides.R.w), w = snap(s.w)
        if (L === s.sides.L.w && R === s.sides.R.w && w === s.w) return s
        touched = true; moved++
        return { ...s, w, sides: { ...s.sides, L: { ...s.sides.L, w: L }, R: { ...s.sides.R, w: R } } }
      }
      if (s.done === true) return s
      const w = snap(s.w)
      if (w === s.w) return s
      touched = true; moved++
      return { ...s, w }
    })
    return touched ? { ...e, sets } : e
  })
  if (moved) S.active = { ...a, entries }
  return moved
}

/** The gym a saved workout was done at, by name, or null (one from before 1.4.4, or no gyms). */
export const workoutGymName = w => (isMap(w?.gym) && String(w.gym.name || '').trim()) || null

/**
 * Where History says a saved workout was done (thanks @lodepav, whose #1097 had the idea):
 * only with two gyms or more, since with one the line would say nothing. A gym renamed since goes
 * by its name now; one deleted since by the name the workout kept. Null otherwise.
 */
export function workoutGymLabel(S, w) {
  const gyms = gymsOf(S)
  if (gyms.length < 2 || !isMap(w?.gym) || w.gym.id == null) return null
  const now = gyms.find(g => g.id === w.gym.id)
  return now ? gymLabel(now) : workoutGymName(w)
}

/**
 * The state the workout screen loads plates from: a saved workout being edited reads the gym it was
 * done at, so its plate lines say what was on the bar there; a live session reads the active gym.
 */
export const sessionGymView = S => (S?.active?.editingWorkoutId && isMap(S.active.gym) ? gymView(S, S.active.gym.id) : S)
