// @vitest-environment happy-dom
// Review 3, R10: no switch anywhere. A 1.4.3 app (top-level lists only) sets "Your bars", syncs, then
// puts them back to the built-in ones (not synced yet). Meanwhile a current device with an unrelated
// unsent change gets the 409 and merges the first edit. Then the 1.4.3 app syncs its second edit.
import { it, expect } from 'vitest'
import { world, startAt, gym, clone } from './zz-r3-util.js'
const say = (...a) => console.log(...a)
const J = JSON.stringify
function run(name, extra) {
  const W = world(name)
  const base = startAt({ g0: () => {}, g1: () => {} })
  let server = clone(base), old = clone(base), D = clone(base)
  old = W.change(old, s => { s.barDefaults = { kg: { barbell: 15 } } }, 5010, 'v143'); server = clone(old)
  old = W.change(old, s => { delete s.barDefaults }, 5030, 'v143')            // back to the built-in bars: the later edit
  D = W.idle(D, 5040)
  D = W.merge(D, server)                                                       // at 5050 by the clock; stamps come from the copies
  if (extra) D = W.idle(D, 5055)
  server = clone(D)
  old = W.merge(old, server, 'v143'); server = clone(old)
  D = clone(server); D = W.idle(D, 6000); server = clone(D)
  return { top: server.barDefaults ?? 'built-in', g0: Object.keys(gym(server, 'g0').barDefaults || {}).length ? gym(server, 'g0').barDefaults : 'built-in', f: gym(server, 'g0')._f?.barDefaults, ed: server.edited?.barDefaults }
}
it('R10 a 1.4.3 app edits the bars twice; a current device merges in between', () => {
  const m = run('main'), h = run('head'), m2 = run('main', true)
  say('R10 main:', J(m))
  say('R10 head:', J(h))
  say('R10 main, with one more change on the current device right after its merge:', J(m2))
  expect(J(h.top)).toBe(J(m.top))
})
