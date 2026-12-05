// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, say } from './zz-h.js'
const bar = S => S.barDefaults?.kg?.barbell
const setBar = (S, v) => { S.barDefaults = { kg: { barbell: v } } }
const own = (S, id) => S.equipProfiles.find(p => p.id === id).barDefaults?.kg?.barbell
// R7 (every device on this fix, no old apps): the bars have no stamp of their own, so a merge that makes the gym take
// the top-level bars stamps the gym's field with the time of the merge (settleGyms). An edit of the bars made EARLIER
// by a third device, still unsent, then loses to it.
for (const world of ['main', 'head']) it('R7 ' + world, () => {
  const w = W(world)
  const base = w.agreed()
  const A = w.change(base, s => setBar(s, 12), 3000)                 // A edits the bars (12), sends
  let B = w.change(base, s => { s.restSec = 61 }, 3100)               // B changes something else, then pulls A's
  B = w.sync(B, A, undefined, 3200)                                                    // ...merge at 3200: B's gym takes the bars
  // (the store stamps with Date.now() at merge time, here later than C's edit)
  const C = w.change(base, s => setBar(s, 9), 3150)                  // C edited the bars at 3150 (after A, before B's merge), not sent yet
  const S2 = B                                                        // B sends
  const m = w.sync(C, S2, undefined, 3400), m2 = w.sync(S2, C, undefined, 3400)
  say(`   [R7 dbg ${world}] B.home._f=${JSON.stringify(B.equipProfiles[0]._f)} B.ed.bar=${B.edited?.barDefaults} C.home._f=${JSON.stringify(C.equipProfiles[0]._f)} C.ed.bar=${C.edited?.barDefaults} m.home._f=${JSON.stringify(m.equipProfiles[0]._f)} m.ed.bar=${m.edited?.barDefaults}`)
  say(`[R7 ${world}] C merges: top=${bar(m)} gym=${own(m, 'home')} | other order: top=${bar(m2)} gym=${own(m2, 'home')}   (C's 9 is the newest edit)`)
})
