// REVIEW 3 (patch-fuzz3.mjs made this from zz-fuzz-lib.js).
// Differential fuzz of the gym-inventory sync: main (97f0c9192) against HEAD (7c24b6d78).
// World 'main': every 1.4.6+ device runs main's gym-inventory.js and never settles at a merge.
// World 'head': "head" devices run HEAD's module and settle (settleGyms) after a merge / tab join.
// Devices of kind 'v146' always run main's module; 'v143' never touch the gyms' own copies.
import { DEF } from '../store/useStore.js'
import * as NEW from './gym-inventory.js'
import * as OLD from './zz-gym-inventory-main.js'
import { mergeStates, stampChange, stampRestore, stampReplace, highestStamp, keepReset, resetIdsOf, mergeResetIds, stampEntries } from './sync-merge.js'
import { mergeStates as mergeMain, stampRestore as stampRestoreMain, stampReplace as stampReplaceMain } from './zz-sync-merge-main.js'

export const clone = o => (o === undefined ? o : JSON.parse(JSON.stringify(o)))
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v)
export function rng(seed) { let s = seed >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296 }
function deepFreeze(o) {
  if (!o || typeof o !== 'object' || Object.isFrozen(o)) return o
  Object.freeze(o)
  for (const v of Object.values(o)) deepFreeze(v)
  return o
}
export const KINDS = ['plates', 'dumbbells', 'stackWeights', 'barDefaults']
const KEYS = { plates: ['kg', 'lb'], dumbbells: ['kg', 'lb', 'none'], stackWeights: ['m1', 'm2'], barDefaults: ['all'] }
const UNIV = { plates: ['kg', 'lb'], dumbbells: ['kg', 'lb', 'none'], stackWeights: ['m1', 'm2', 'm3'], barDefaults: ['all'] }
// What each gym starts with when the gyms differ (cfg.hetero).
const HET = {
  g0: { plates: ['kg'], dumbbells: ['kg'], stackWeights: ['m1'], barDefaults: ['all'] },
  g1: { plates: ['kg', 'lb'], dumbbells: ['kg', 'none'], stackWeights: ['m2'], barDefaults: [] },
  g2: { plates: ['lb'], dumbbells: ['lb'], stackWeights: [], barDefaults: ['all'] },
}
export function get(inv, kind, key) {
  if (!inv) return undefined
  if (kind === 'barDefaults') return inv.barDefaults?.kg?.barbell ?? 0
  const e = inv[kind]?.[key]
  if (e === undefined || e === null) return undefined
  if (kind === 'dumbbells') return key === 'none' ? e.on : (e.weights?.[0] ?? 'clr')
  if (kind === 'plates') { const k = Object.keys(e).find(x => x !== '_ts' && x !== '_l'); return k == null ? 'clr' : Number(k) }
  return e.weights?.[0] ?? 'clr'
}
function put(S, kind, key, v, now) {
  // a cleared entry, the way the screens write one: stamped, not deleted
  if (v === 'clr') { S[kind] = { ...(S[kind] || {}), [key]: kind === 'dumbbells' ? { weights: [], _ts: now } : { _ts: now } }; return }
  if (kind === 'dumbbells') S.dumbbells = { ...(S.dumbbells || {}), [key]: key === 'none' ? { on: v, _ts: now } : { weights: [v], _ts: now } }
  else if (kind === 'plates') S.plates = { ...(S.plates || {}), [key]: { [v]: 1, _ts: now } }
  else if (kind === 'stackWeights') S.stackWeights = { ...(S.stackWeights || {}), [key]: { unit: 'kg', weights: [v], _ts: now } }
  else if (v === 0) delete S.barDefaults
  else S.barDefaults = { kg: { barbell: v } }
}
const bare = e => (isMap(e) && '_ts' in e ? { ...e, _ts: 0, _l: undefined } : e)
const J = JSON.stringify
function alike(k, a, b) {
  a = isMap(a) ? a : {}; b = isMap(b) ? b : {}
  if (k === 'barDefaults') return J(a) === J(b)
  const ka = Object.keys(a)
  return ka.length === Object.keys(b).length && ka.every(key => key in b && J(bare(a[key])) === J(bare(b[key])))
}
const content = S => J({ ...S, _ts: 0, active: null })
const gymsOf = S => (Array.isArray(S?.equipProfiles) ? S.equipProfiles : []).filter(p => p && p.id != null)
export const sum = S => `act=${S.activeEquipId} inv=${S.invGym} ed.inv=${S.edited?.invGym || 0} ed.bar=${S.edited?.barDefaults || 0} ed.ord=${S.edited?.routineOrder || 0} ts=${S._ts}\n        top ` + invSum(S) +
  gymsOf(S).map(p => `\n        ${p.id} ` + invSum(p) + ' _f=' + J(p._f || {}) + ' _ts=' + p._ts).join('')
const invSum = inv => KINDS.filter(k => !globalThis.__only || k.startsWith(globalThis.__only)).map(k => k.slice(0, 2) + ':' + (!(k in inv) ? '-' : k === 'barDefaults' ? J(inv[k]?.kg?.barbell ?? 0) :
  Object.entries(inv[k] || {}).map(([key, e]) => key + '=' + (key === 'none' ? e.on : get({ [k]: inv[k] }, k, key)) + '@' + e?._ts).join(','))).join(' ')

/** The actions of one seed. `cfg.w` gives each action type its weight. */
export function gen(seed, cfg) {
  const r = rng(seed)
  const types = Object.keys(cfg.w), total = types.reduce((s, k) => s + cfg.w[k], 0)
  const out = []
  for (let i = 0; i < cfg.steps; i++) {
    let x = r() * total, type = types[0]
    for (const k of types) { if (x < cfg.w[k]) { type = k; break } x -= cfg.w[k] }
    out.push({ type, d: Math.floor(r() * cfg.kinds.length), a: r(), b: r(), c: r() })
  }
  return out
}

/** Runs `actions` in one world. Returns { fails: Set, detail: [], log: [] }. */
export function exec(world, cfg, actions, seed, TRACE = false) {
  const r0 = rng(seed ^ 0x9e3779b9)
  const fails = new Set(), detail = [], log = []
  const libOf = dev => (dev.kind === 'head' ? (world !== 'main' ? NEW : OLD) : dev.kind === 'v146' ? OLD : null)
  const settles = dev => dev.kind === 'head' && world !== 'main' && world !== 'lazy'
  const bad = (code, msg) => { fails.add(code); detail.push(code + ' ' + msg) }
  let n = 100, gid = 0, t = 5000
  // ---- the start
  const start = { ...clone(DEF), unit: 'kg', _ts: 100, routines: [{ id: 'r1', name: 'a', ex: [], _ts: 5 }, { id: 'r2', name: 'b', ex: [], _ts: 6 }] }
  const exp = {}
  const keysOf = kind => (cfg.keys === 1 ? KEYS[kind].slice(0, 1) : KEYS[kind])
  const univ = kind => (cfg.hetero ? UNIV[kind] : keysOf(kind))
  const loose = new Set()
  const unstamp = (S, kind, key) => { if (cfg.bare && key === 'kg' && S[kind]?.[key]) { const { _ts, ...rest } = S[kind][key]; S[kind] = { ...S[kind], [key]: rest } } }
  const seedSame = (S, base) => { let v = base; for (const kind of KINDS) for (const key of keysOf(kind)) { if (key === 'none') continue; put(S, kind, key, ++v, 51); unstamp(S, kind, key) } }
  const seedHet = (S, g, base, ts) => {
    let v = base
    for (const kind of KINDS) {
      if (kind === 'barDefaults') { if (HET[g][kind].length) put(S, kind, 'all', ++v, ts); else delete S.barDefaults; continue }
      S[kind] = {}
      for (const key of HET[g][kind]) { put(S, kind, key, key === 'none' ? true : ++v, ts); unstamp(S, kind, key) }
    }
  }
  const seedInv = (S, base, g = 'g0', ts = 51) => (cfg.hetero ? seedHet(S, g, base, ts) : seedSame(S, base))
  seedInv(start, 0)
  let base
  if (cfg.start === 'nogym') {
    base = start; base._ts = stampChange(null, base, 1000)
  } else if (cfg.start === 'unmigrated') {
    start.equipProfiles = ['g0', 'g1'].map((id, i) => (cfg.bare ? { id, name: id, equipment: ['dumbbell'], accV: 2 } : { id, name: id, equipment: ['dumbbell'], accV: 2, _ts: 10 + i }))
    start.activeEquipId = 'g0'; gid = 2
    base = start; base._ts = stampChange(null, base, 1000)
  } else {
    start.equipProfiles = ['g0', 'g1', 'g2'].map((id, i) => (cfg.bare ? { id, name: id, equipment: ['dumbbell'], accV: 2 } : { id, name: id, equipment: ['dumbbell'], accV: 2, _ts: 10 + i }))
    start.activeEquipId = 'g0'; gid = 3
    // Migrated by main's module, as 1.4.4 to 1.4.6 did; HEAD's does the same for a start like this.
    base = OLD.syncGymInventory(start, null, 1000); base._ts = stampChange(null, base, 1000)
    // Each gym gets lists of its own, edited there in turn, ending at g0.
    const ch = (prev, fn, now) => { const S = clone(prev); fn(S); OLD.syncGymInventory(S, prev, now); S._ts = stampChange(prev, S, now); return S }
    let tt = 1100
    for (const g of ['g1', 'g2', 'g0']) {
      base = ch(base, s => { OLD.switchGym(s, g, tt) }, tt); tt += 10
      if (g !== 'g0') { base = ch(base, s => { seedInv(s, g === 'g1' ? 20 : 40, g, tt) }, tt); tt += 10 }
    }
  }
  const noteAll = S => { for (const p of gymsOf(S)) { exp[p.id] = {}; for (const kind of KINDS) if (kind in p) for (const key of univ(kind)) { const v = get(p, kind, key); if (v !== undefined) exp[p.id][kind + '|' + key] = v } } }
  if (cfg.start === 'gyms') noteAll(base)
  const server = { S: clone(base), rev: 1 }
  const devs = cfg.kinds.map(kind => ({ kind, S: clone(base), dirty: false, rev: 1, off: cfg.skew ? Math.floor(r0() * 2000) - 1000 : 0, tab: null }))
  const snaps = []
  let evId = 0
  const edits = [], moves = []
  for (const d of devs) d.seen = new Set()
  server.seen = new Set()
  const union = (a, b) => new Set([...a, ...b])
  const seenOf = (dev, target) => (target === 'tab' ? dev.tabSeen : dev.seen)
  const lastUnseen = (dev, target, g) => { const m = moves[moves.length - 1]; return !!m && m.to !== g && !seenOf(dev, target).has(m.id) }
  const mirrorEdit = (dev, target, g) => (cfg.noMirror === 'last' ? lastUnseen(dev, target, g) : cfg.noMirror && moves.some(m => m.to !== g && !seenOf(dev, target).has(m.id)))
  // any other change: in 'last' mode it must not leave a copy of another gym's lists owed
  const idleBlocked = dev => cfg.noMirror === 'last' && lastUnseen(dev, 'S', gymOf(dev))
  const noteIdle = dev => { if (cfg.noMirror === 'last') noteE(dev, 'S', gymOf(dev)) }
  const mirrorMove = (dev, target, to) => cfg.noMirror && edits.some(e => e.g !== to && !seenOf(dev, target).has(e.id))
  const noteE = (dev, target, g) => { const sn = seenOf(dev, target); edits.push({ id: ++evId, g, seen: new Set(sn) }); sn.add(evId) }
  const noteM = (dev, target, to) => { const sn = seenOf(dev, target); moves.push({ id: ++evId, to, seen: new Set(sn) }); sn.add(evId) }

  // ---- invariants (HEAD's module only)
  const checkSettled = (S, where) => {
    if (S.invGym == null || S.invGym !== S.activeEquipId) return
    const A = gymsOf(S).find(p => p.id === S.invGym)
    if (!A || KINDS.some(k => !(k in A))) return
    for (const k of KINDS) if (!alike(k, S[k], A[k])) bad('INV:topown', `${where}: ${k} top=${J(S[k])} own=${J(A[k])}`)
  }
  const update = (dev, mut, now, target = 'S') => {
    const prev = dev[target]
    deepFreeze(prev)
    const S = { ...prev }
    const lib = libOf(dev)
    try {
      mut(S, lib)
      for (const k of ['deleted', 'edited']) if (S[k] && typeof S[k] === 'object' && S[k] === prev[k]) S[k] = clone(S[k])
      const at = lib === NEW ? Math.max(now, highestStamp(prev) + 1) : now
      if (lib) lib.syncGymInventory(S, prev, at)
      S._ts = stampChange(prev, S, at)
    } catch (e) { bad(lib === NEW ? 'INV:throw' : 'THROW', String(e && e.message).slice(0, 120)); return }
    dev[target] = S
    if (target === 'S') dev.dirty = true
    if (lib === NEW) {
      checkSettled(S, 'update')
      const again = clone(S); NEW.syncGymInventory(again, null, now)
      if (S.invGym != null && JSON.stringify(again, (k, v) => (k === '_ts' || k === '_l' ? undefined : v)) !== JSON.stringify(S, (k, v) => (k === '_ts' || k === '_l' ? undefined : v))) bad('INV:idem-sync', 'after update ' + [...Object.keys(again).filter(k => k !== 'equipProfiles' && J(again[k]) !== J(S[k])).map(k => k + ': ' + J(S[k]) + ' -> ' + J(again[k])), ...(again.equipProfiles || []).flatMap((g, i) => Object.keys(g).filter(k => J(g[k]) !== J(S.equipProfiles[i]?.[k])).map(k => g.id + '.' + k + ': ' + J(S.equipProfiles[i]?.[k]) + ' -> ' + J(g[k])))].join(' | ').slice(0, 700))
    }
  }
  const merge = (dev, mine, theirs, opts) => {
    const merged = Object.assign(clone(DEF), (libOf(dev) === NEW ? mergeStates : mergeMain)(mine, theirs, opts))
    return merged
  }
  const push = dev => { server.S = clone(dev.S); server.rev++; dev.rev = server.rev; dev.dirty = false; server.seen = union(server.seen, dev.seen) }
  const sync = (dev, now) => {
    if (!dev.dirty) { if (dev.rev !== server.rev) { dev.S = clone(server.S); dev.rev = server.rev; dev.seen = union(dev.seen, server.seen) } return 'pull' }
    if (dev.rev === server.rev) { push(dev); return 'push' }
    const merged = merge(dev, dev.S, clone(server.S))
    merged._ts = Math.max(now, Number(merged._ts) || 0)
    dev.S = merged
    dev.seen = union(dev.seen, server.seen)
    push(dev)
    return 'merge'
  }
  const gymOf = dev => (libOf(dev) ? (dev.S.invGym ?? dev.S.activeEquipId) : dev.S.activeEquipId) ?? '_'
  const origin = {}
  const noteEdit = (g, kind, key, v) => { (exp[g] = exp[g] || {})[kind + '|' + key] = v; if (typeof v === 'number' && v) (origin[v] = origin[v] || new Set()).add(g) }
  const shown = []
  const trace = m => {
    log.push(m)
    if (!TRACE) return
    const lines = []
    devs.forEach((d, i) => { const x = `   d${i}(${d.kind}${d.dirty ? '*' : ''}) ` + sum(d.S); if (shown[i] !== x) { shown[i] = x; lines.push(x) } })
    const x = '   srv ' + sum(server.S)
    if (shown.srv !== x) { shown.srv = x; lines.push(x) }
    globalThis.__say(`[${world}] ${m}\n` + lines.join('\n'))
  }

  const editOn = (dev, a, target, now, g) => {
    const kind = KINDS[Math.floor(a.a * (cfg.kindsOfInv || 4)) % 4]
    const keys = univ(kind), key = keys[Math.floor(a.b * keys.length)]
    const cur = dev[target]
    if (mirrorEdit(dev, target, g)) return 'skipped (mirror)'
    const v = key === 'none' ? !(cur.dumbbells?.none?.on === true) : kind === 'barDefaults' && a.c < 0.15 ? 0 : cfg.hetero && kind !== 'barDefaults' && a.c > 0.88 ? 'clr' : ++n
    // an "edit" that says what the list says already is none (bars put back to the built-in ones where none were set)
    if (get(cur, kind, key) === v) return 'noop'
    update(dev, s => put(s, kind, key, v, now), now, target)
    noteEdit(g, kind, key, v); noteE(dev, target, g)
    return `${kind}.${key}=${v} at ${g}`
  }
  const switchOn = (dev, a, target, now) => {
    const gs = gymsOf(dev[target])
    if (!gs.length) return null
    const id = gs[Math.floor(a.a * gs.length)].id
    if (dev[target].activeEquipId === id && (dev[target].invGym ?? id) === id) return id + ' (already)'
    if (mirrorMove(dev, target, id)) return id + ' skipped (mirror)'
    update(dev, (s, lib) => { if (lib) lib.switchGym(s, id, now); else s.activeEquipId = id }, now, target)
    noteM(dev, target, id)
    return id
  }

  for (const a of actions) {
    t += 10
    const dev = devs[a.d % devs.length], di = a.d % devs.length
    let now = t + dev.off
    if (cfg.coarse) now = Math.floor(now / cfg.coarse) * cfg.coarse
    const lib = libOf(dev)
    let msg = `${t} d${di}(${dev.kind}) ${a.type}`
    switch (a.type) {
      case 'switch': { const id = switchOn(dev, a, 'S', now); msg += ' ' + id; break }
      case 'edit': msg += ' ' + editOn(dev, a, 'S', now, gymOf(dev)); break
      case 'other': if (idleBlocked(dev)) { msg += ' skipped (mirror)'; break } update(dev, s => { s.restSec = (s.restSec || 60) + 1 }, now); noteIdle(dev); break
      case 'reorder': if (idleBlocked(dev)) { msg += ' skipped (mirror)'; break } update(dev, s => { s.routines = [...(s.routines || [])].reverse() }, now); noteIdle(dev); break
      case 'sync': msg += ' -> ' + sync(dev, now); break
      case 'copy': {
        if (!lib) break
        const gs = gymsOf(dev.S).filter(p => p.id !== dev.S.activeEquipId)
        if (!gs.length || !dev.S.activeEquipId) break
        const from = gs[Math.floor(a.a * gs.length)]
        const kind = KINDS[Math.floor(a.b * 4)]
        const exId = kind === 'stackWeights' && a.c < 0.5 ? 'm1' : null
        if (exId && !lib.gymHasStack(dev.S, from.id, exId)) break
        const g = gymOf(dev)
        if (mirrorEdit(dev, 'S', g)) break
        update(dev, s => { lib.copyInventory(s, from.id, kind, { exId, now }) }, now); noteE(dev, 'S', g)
        for (const key of univ(kind)) {
          if (exId && key !== exId) continue
          const v = get(from, kind, key)
          if (v === undefined) { if (exp[g]) delete exp[g][kind + '|' + key] } else noteEdit(g, kind, key, v)
        }
        msg += ` ${kind}${exId ? '.' + exId : ''} from ${from.id} into ${g}`
        break
      }
      case 'addgym': {
        const id = 'g' + (gid++)
        const first = !gymsOf(dev.S).length
        if (first && mirrorMove(dev, 'S', id)) { gid--; break }
        update(dev, s => { s.equipProfiles = [...(s.equipProfiles || []), { id, name: id, equipment: ['dumbbell'], accV: 2 }]; if (!s.activeEquipId) s.activeEquipId = id }, now)
        if (first && exp._) exp[id] = { ...exp._ }
        if (!first) loose.add(id)
        if (first) noteM(dev, 'S', id)
        msg += ' ' + id
        break
      }
      case 'delgym': {
        const gs = gymsOf(dev.S)
        if (!gs.length) break
        const p = gs[Math.floor(a.a * gs.length)]
        if (mirrorMove(dev, 'S', '?')) break
        update(dev, (s, L) => {
          const rest = (s.equipProfiles || []).filter(x => x.id !== p.id)
          if (L && s.activeEquipId === p.id && rest[0]) L.switchGym(s, rest[0].id, now)
          s.equipProfiles = (s.equipProfiles || []).filter(x => x.id !== p.id)
          if (s.activeEquipId === p.id) s.activeEquipId = null
          if (s.invGym === p.id) delete s.invGym
        }, now)
        delete exp[p.id]; noteM(dev, 'S', '?')
        msg += ' ' + p.id
        break
      }
      case 'upgrade': if (dev.kind !== 'head') { msg += ` ${dev.kind}->head`; dev.kind = 'head' } break
      case 'unit': {
        if (idleBlocked(dev)) break
        noteIdle(dev)
        const S0 = dev.S
        const S = clone({ ...S0, unit: S0.unit === 'lb' ? 'kg' : 'lb' })
        S.unitSet = { at: Math.max(now, highestStamp(S0) + 1), convert: false }
        S._ts = Math.max(now, Number(S._ts) || 0)
        dev.S = S; dev.dirty = true
        break
      }
      case 'reset': {
        if (mirrorMove(dev, 'S', '?')) break
        const cur = dev.S
        const S = clone(DEF)
        S.resetAt = Math.max(now, highestStamp(cur) + 1)
        S.resetIds = mergeResetIds(cur.resetIds, resetIdsOf(cur))
        S._ts = Math.max(now, Number(cur._ts) || 0)
        dev.S = keepReset(cur, S)
        noteM(dev, 'S', '?')
        push(dev)   // a forced push
        for (const k of Object.keys(exp)) delete exp[k]
        break
      }
      case 'backup': snaps.push(clone(dev.S)); msg += ' #' + (snaps.length - 1); break
      case 'restore': {
        if (!snaps.length || mirrorMove(dev, 'S', '?')) break
        const idx = Math.floor(a.a * snaps.length)
        let backup = clone(snaps[idx])
        if (a.c > 0.85) {   // a backup from before 1.4.4
          delete backup.invGym
          backup.equipProfiles = (backup.equipProfiles || []).map(p => { const q = { ...p }; for (const k of KINDS) delete q[k]; return q })
          msg += ' (pre-1.4.4)'
        }
        const cur = dev.S
        const online = a.b < 0.7
        const srv = online ? clone(server.S) : null
        const at = Math.max(now, highestStamp(cur) + 1, highestStamp(srv) + 1, highestStamp(backup) + 1)
        const next = Object.assign(clone(DEF), backup)
        const mode = a.b < 0.4 || !online ? 'replace' : a.b < 0.55 ? 'merge' : 'merge-local'
        if (mode === 'replace') {
          ;(libOf(dev) === NEW ? stampRestore : stampRestoreMain)(next, [cur, srv], at)
          ;(libOf(dev) === NEW ? stampReplace : stampReplaceMain)(next, [cur, srv].filter(Boolean), at)
          next._ts = at
          dev.S = keepReset(cur, clone(next))
          // the oracle: what the restore stamped as the latest choice
          const others = [cur, srv].filter(Boolean)
          const inBackup = new Set(gymsOf(next).map(p => p.id))
          for (const o of others) for (const p of gymsOf(o)) if (!inBackup.has(p.id)) delete exp[p.id]
          for (const p of gymsOf(next)) for (const kind of KINDS) for (const key of univ(kind)) {
            const v = get(p, kind, key)
            if (others.some(o => { const q = gymsOf(o).find(x => x.id === p.id); return q && J(q[kind]) !== J(p[kind]) })) { if (v === undefined) { if (exp[p.id]) delete exp[p.id][kind + '|' + key] } else noteEdit(p.id, kind, key, v) }
          }
          const owner = next.invGym ?? next.activeEquipId ?? '_'
          for (const kind of KINDS) for (const key of univ(kind)) {
            const v = get(next, kind, key)
            if (v === undefined) continue
            if (kind === 'barDefaults' || others.some(o => get(o, kind, key) !== undefined && get(o, kind, key) !== v)) noteEdit(owner, kind, key, v)
          }
          if (online) { dev.rev = server.rev; push(dev) } else dev.dirty = true
        } else {
          const oth = mode === 'merge-local' ? (libOf(dev) === NEW ? mergeStates : mergeMain)(cur, srv) : srv
          const merged = keepReset(oth, keepReset(cur, Object.assign(clone(DEF), (libOf(dev) === NEW ? mergeStates : mergeMain)(next, oth, { prefer: 'a' }))))
          ;(libOf(dev) === NEW ? stampRestore : stampRestoreMain)(merged, [cur, srv, next], at)
          merged._ts = at
          dev.S = merged; dev.rev = server.rev; dev.dirty = true
          const owner = merged.invGym ?? merged.activeEquipId ?? '_'
          // the restored gym: what the backup held for it, where the backup names it; else what the merge left on top
          const named = next.invGym != null && next.invGym === merged.invGym
          for (const kind of KINDS) for (const key of univ(kind)) {
            const v = get(named ? next : merged, kind, key)
            if (v !== undefined) noteEdit(owner, kind, key, v)
            else if (named && cfg.hetero && exp[owner]) { delete exp[owner][kind + '|' + key]; loose.add(owner) }
          }
          for (const p of gymsOf(next)) for (const kind of KINDS) for (const key of univ(kind)) { const v = get(p, kind, key); if (v !== undefined && p.id !== owner) noteEdit(p.id, kind, key, v) }
        }
        noteM(dev, 'S', '?'); if (mode !== 'replace' || online) dev.seen = union(dev.seen, server.seen)
        msg += ` #${idx} ${mode}${online ? '' : ' offline'}`
        break
      }
      case 'signin': {
        if (!dev.dirty) break
        const merged = merge(dev, clone(server.S), dev.S, { prefer: 'a' })
        merged._ts = Math.max(now, Number(merged._ts) || 0)
        dev.S = merged; dev.seen = union(dev.seen, server.seen); push(dev)
        break
      }
      case 'tab': {
        if (!dev.tab) { dev.tab = clone(dev.S); dev.tabSeen = new Set(dev.seen); msg += ' fork'; break }
        if (a.c < 0.3) { const id = switchOn(dev, a, 'tab', now); msg += ' tab-switch ' + id; break }
        if (a.c < 0.6) { msg += ' tab-edit ' + editOn(dev, a, 'tab', now, (lib ? (dev.tab.invGym ?? dev.tab.activeEquipId) : dev.tab.activeEquipId) ?? '_'); break }
        const merged = merge(dev, dev.S, dev.tab)
        merged._ts = Math.max(now, Number(merged._ts) || 0)
        dev.S = merged; dev.tab = null; dev.dirty = true; dev.seen = union(dev.seen, dev.tabSeen)
        msg += ' join'
        break
      }
    }
    trace(msg)
  }

  // ---- the end: every device makes a change that touches nothing here, and syncs, until all is quiet
  for (const d of devs) if (d.tab) { const m = merge(d, d.S, d.tab); m._ts = Math.max(t, Number(m._ts) || 0); d.S = m; d.tab = null; d.dirty = true }
  let quiet = false, rounds = 0
  for (; rounds < 10 && !quiet; rounds++) {
    quiet = true
    for (const dev of devs) {
      t += 10
      const before = content(dev.S)
      const keep = dev.S, wasDirty = dev.dirty
      if (libOf(dev)) {
        update(dev, () => {}, t + dev.off)
        if (content(dev.S) === before) { dev.S = keep; dev.dirty = wasDirty } else { quiet = false; if (rounds >= 8) trace('IDLE-DIFF ' + dev.kind + ' ' + [...Object.keys(dev.S).filter(k => !['_ts', 'equipProfiles'].includes(k) && J(dev.S[k]) !== J(keep[k])).map(k => k + ': ' + J(keep[k]) + ' -> ' + J(dev.S[k])), ...(dev.S.equipProfiles || []).flatMap((g, i) => Object.keys(g).filter(k => J(g[k]) !== J(keep.equipProfiles[i]?.[k])).map(k => g.id + '.' + k + ': ' + J(keep.equipProfiles[i]?.[k]) + ' -> ' + J(g[k])))].join(' | ').slice(0, 800)) }
      }
      const did = sync(dev, t + dev.off)
      if (did !== 'pull' || content(dev.S) !== before) quiet = false
    }
    trace(`end round ${rounds}`)
  }
  if (!quiet) bad('PINGPONG', `not quiet after ${rounds} rounds`)
  const sigs = new Set(devs.map(d => content(d.S)))
  if (sigs.size > 1) bad('DIVERGE', `${sigs.size} different copies`)
  const S = devs[0].S
  for (const p of gymsOf(S)) {
    const e = exp[p.id] || {}
    for (const [kk, want] of Object.entries(e)) {
      const [kind, key] = kk.split('|')
      const got = get(p, kind, key)
      if (got !== want) bad(`${typeof got === 'number' && origin[got] && !origin[got].has(p.id) ? 'CLOB' : 'LOST'}|${p.id}|${kk}`, `got ${got} want ${want}`)
    }
  }
  if (cfg.hetero && cfg.start === 'gyms') for (const p of gymsOf(S)) {
    const e = exp[p.id]
    if (!e || loose.has(p.id)) continue
    for (const kind of KINDS) {
      if (kind === 'barDefaults' || !(kind in p)) continue
      for (const key of univ(kind)) {
        if ((kind + '|' + key) in e) continue
        const got = get(p, kind, key)
        if (got !== undefined && got !== 'clr' && got !== false) bad(`APPEAR|${p.id}|${kind}|${key}`, `got ${got}, never set there`)
      }
    }
  }
  if (!gymsOf(S).length && exp._) for (const [kk, want] of Object.entries(exp._)) { const [kind, key] = kk.split('|'); const got = get(S, kind, key); if (got !== want) bad(`_|${kk}`, `got ${got} want ${want}`) }
  const A = gymsOf(S).find(p => p.id === S.activeEquipId)
  if (A && S.invGym === A.id) for (const k of KINDS) if (k in A && !alike(k, S[k], A[k])) bad(`TOPOWN|${k}`, `top=${J(S[k])} own=${J(A[k])}`)
  const mirror = cfg.noMirror === 'last' ? false : edits.some(e => moves.some(m => m.to !== e.g && !e.seen.has(m.id) && !m.seen.has(e.id)))
  return { fails, detail, log, final: S, mirror }
}

/** main against HEAD for one list of actions. */
export function compare(cfg, actions, seed, hw = 'head') {
  const m = exec('main', cfg, actions, seed), h = exec(hw, cfg, actions, seed)
  const onlyHead = [...h.fails].filter(x => !m.fails.has(x)), onlyMain = [...m.fails].filter(x => !h.fails.has(x))
  const cls = !onlyHead.length && !onlyMain.length ? (h.fails.size ? 'same-bad' : 'same-ok') : onlyHead.length && onlyMain.length ? 'mixed' : onlyHead.length ? 'regression' : 'fixed'
  return { cls, onlyHead, onlyMain, m, h, mirror: m.mirror }
}

/** The shortest list of actions that still shows a failure only HEAD has (of the kind `want`). */
export function shrink(cfg, actions, seed, want, hw = 'head', clean = false) {
  const test = as => { const c = compare(cfg, as, seed, hw); return (!clean || !c.mirror) && c.onlyHead.some(x => want(x)) }
  let cur = actions.slice()
  for (let size = Math.ceil(cur.length / 2); size >= 1; size = Math.floor(size / 2)) {
    for (let i = 0; i + size <= cur.length;) {
      const cand = [...cur.slice(0, i), ...cur.slice(i + size)]
      if (test(cand)) cur = cand; else i += size
    }
    if (size === 1) break
  }
  let moved = true
  while (moved) {
    moved = false
    for (let i = 0; i < cur.length; i++) { const cand = [...cur.slice(0, i), ...cur.slice(i + 1)]; if (test(cand)) { cur = cand; moved = true; i-- } }
  }
  return cur
}
