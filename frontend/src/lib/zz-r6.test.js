// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, view, say } from './zz-h.js'
const set = (S, w, ts) => { S.dumbbells = { ...S.dumbbells, kg: { weights: w, _ts: ts } } }
// R6: a 1.4.6 device (main's module) switches to Big gym before it has pulled, and pushes; the other device (this fix, or main
// in the all-main world) edited Big gym earlier, then switched away and back before it synced.
for (const world of ['main', 'head']) it('R6 ' + world, () => {
  const w = W(world), old = W('main')
  const base = w.agreed()
  let d0 = w.change(base, (s, l) => { l.switchGym(s, 'big', 5010) }, 5010)
  d0 = w.change(d0, s => set(s, [10, 20, 30, 40], 5020), 5020)                       // the edit
  const d2 = old.change(base, (s, l) => { l.switchGym(s, 'big', 5030) }, 5030)        // stale switch on a 1.4.6 device
  d0 = w.change(d0, (s, l) => { l.switchGym(s, 'home', 5040) }, 5040)
  const server = d2                                                                   // d2 pushes
  d0 = w.change(d0, (s, l) => { l.switchGym(s, 'big', 5060) }, 5060)
  const m = w.sync(d0, server), m2 = w.sync(server, d0)
  say(`[R6 ${world}] d0 merges: ${view(m)} | other order: ${view(m2)}   (the edit is [10,20,30,40])`)
})
