// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, view, say } from './zz-h.js'
const set = (S, w, ts) => { S.dumbbells = { ...S.dumbbells, kg: { weights: w, _ts: ts } } }
// R9: both devices on this fix. d1 edits Big gym, then switches to Home and back to Big (before syncing); d2 switched to Big
// before it had pulled (the issue's case) and sends.
for (const world of ['main', 'head']) it('R9 ' + world, () => {
  const w = W(world)
  const base = w.agreed()
  let d1 = w.change(base, (s, l) => { l.switchGym(s, 'big', 5010) }, 5010)
  d1 = w.change(d1, s => set(s, [10, 20, 30, 40], 5020), 5020)                // the edit
  const d2 = w.change(base, (s, l) => { l.switchGym(s, 'big', 5030) }, 5030)   // stale switch, no edit
  d1 = w.change(d1, (s, l) => { l.switchGym(s, 'home', 5040) }, 5040)
  d1 = w.change(d1, (s, l) => { l.switchGym(s, 'big', 5050) }, 5050)
  const server = d2                                                            // d2 sends
  const m = w.sync(d1, server, undefined, 5100), m2 = w.sync(server, d1, undefined, 5100)
  // and without the Home round trip:
  let e1 = w.change(base, (s, l) => { l.switchGym(s, 'big', 5010) }, 5010)
  e1 = w.change(e1, s => set(s, [10, 20, 30, 40], 5020), 5020)
  const n = w.sync(e1, server, undefined, 5100)
  say(`[R9 ${world}] with Home round trip: ${view(m)} | other order: ${view(m2)}\n   [R9 ${world}] without it:            ${view(n)}   (the edit is [10,20,30,40])`)
})
