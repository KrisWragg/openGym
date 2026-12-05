// @vitest-environment happy-dom
import { it } from 'vitest'
import { W, say, clone } from './zz-h.js'
// R3: a stack that only Home has (a one-sided key). Device F switches to Big gym and pushes; device E,
// still at Home and changing nothing about equipment, merges it. Where does Home's stack end up?
const stacks = S => JSON.stringify(Object.keys(S.stackWeights || {}))
for (const world of ['main', 'head']) it('R3 ' + world, () => {
  const w = W(world)
  let base = w.agreed()
  base = w.change(base, s => { s.stackWeights = { m2: { unit: 'kg', weights: [5, 10], _ts: 3000 } } }, 3000)   // Home's own stack
  // everyone has it; Big gym (own copy) has no stack
  const F = w.change(base, (s, l) => { l.switchGym(s, 'big', 4000) }, 4000)
  const E = w.change(base, s => { s.restSec = 61 }, 4100)
  const m = w.sync(E, F)             // E merges F's push
  const own = id => stacks({ stackWeights: m.equipProfiles.find(p => p.id === id).stackWeights })
  let F2 = w.sync(F, m)              // F pulls it
  const F3 = w.change(F2, (s, l) => { l.switchGym(s, 'home', 5000) }, 5000)   // F goes back home later
  const F4 = w.change(F2, (s, l) => { l.switchGym(s, 'home', 5000) }, 5000)
  const F5 = w.change(F3, (s, l) => { l.switchGym(s, 'big', 5100) }, 5100)
  say(`[R3 ${world}] after E merges: act=${m.activeEquipId} top.stacks=${stacks(m)} home.own=${own('home')} big.own=${own('big')}\n   F after pull: top.stacks=${stacks(F2)} big.own=${stacks({ stackWeights: F2.equipProfiles[1].stackWeights })}\n   F back at Big again: top.stacks=${stacks(F5)} big.own=${stacks({ stackWeights: F5.equipProfiles[1].stackWeights })}`)
})
