// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, view, say } from './zz-h.js'
const set = (S, w, ts) => { S.dumbbells = { ...S.dumbbells, kg: { weights: w, _ts: ts } } }
// R1: a third device's newer, unpushed edit against a stale switch that merges with an older edit
for (const world of ['main', 'head']) it('R1 ' + world, () => {
  const w = W(world)
  const base = w.agreed()
  // B at big gym edits twice: Y (3001) pushed, X (3600) not pushed yet
  let B = w.change(base, (s, l) => { l.switchGym(s, 'big', 3000) }, 3000)
  B = w.change(B, s => set(s, [10, 20, 30, 40], 3001), 3001)
  const server1 = B
  B = w.change(B, s => set(s, [10, 20, 30, 50], 3600), 3600)    // X, newest, still on B
  // A is stale (home), switches to big at 4000 (no edit), pulls the server (Y) and pushes
  const A = w.change(base, (s, l) => { l.switchGym(s, 'big', 4000) }, 4000)
  const pushed = w.sync(A, server1)
  const m1 = w.sync(B, pushed), m2 = w.sync(pushed, B)
  say(`[R1 ${world}] after A merge: ${view(pushed)}\n   B merges: ${view(m1)}\n   other order: ${view(m2)}   (X=[10,20,30,50] is the newest edit)`)
})
