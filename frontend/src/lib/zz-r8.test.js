// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, say } from './zz-h.js'
const bar = S => S.barDefaults?.kg?.barbell
const setBar = (S, v) => { if (v == null) delete S.barDefaults; else S.barDefaults = { kg: { barbell: v } } }
const own = (S, id) => S.equipProfiles.find(p => p.id === id).barDefaults?.kg?.barbell
// R8: a 1.4.3 phone sets the bars and then puts them back to the built-in ones (unsent); the desktop (this fix) merges the first
// change in between. The merge stamps the gym's bars with its own time (settleGyms), the phone's later removal is older.
for (const world of ['main', 'head']) it('R8 ' + world, () => {
  const w = W(world)
  const base = w.agreed()
  let P = w.oldChange(base, s => setBar(s, 20), 5010)               // phone: bars 20
  const server = P                                                   // sent
  P = w.oldChange(P, s => setBar(s, null), 5030)                      // phone: bars back to built-in, not sent yet
  let A = w.change(base, s => { s.restSec = 61 }, 5040)               // desktop changes something else...
  A = w.sync(A, server, undefined, 5050)                              // ...then merges what the phone sent (clock 5050)
  const m = w.sync(A, P, undefined, 5100), m2 = w.sync(P, A, undefined, 5100)   // the phone sends its removal
  say(`[R8 ${world}] desktop after merge: top=${bar(A)} gym=${own(A, 'home')} | after the phone's removal: top=${bar(m)} gym=${own(m, 'home')} | other order: top=${bar(m2)} gym=${own(m2, 'home')}   (expected: no bars)`)
})
