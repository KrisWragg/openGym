# #1723 testing reference (working notes, not for commit)

Running list of what was tested and which edge cases came up, for the fresh PR description.
Figures marked "provisional" are from before the latest fixes and get replaced by the final run.

## The bar

Zero regressions against 1.4.6 (`97f0c9192`) in every setup below, judged by running the same
random action sequence against 1.4.6 and against the fix and comparing the outcomes.

## Tests that ship with the change

- `src/lib/gym-switch-stale-list.test.js`: the issue's repro for dumbbells, plates and stack
  weights (9 cases per kind), the marker's rules, merges, the give-back on a switch, a gym's
  first lists, a replacing restore.
- `src/lib/gym-inventory.test.js`: existing tests, three expectations updated for the marker.
- `src/store/useStore.gym-switch-sync.test.jsx`: the two-device scenario through the real store.
- `src/store/useStore.tabs-gym-switch.test.jsx`: two tabs of one browser.

## Mutation check (scratch runner, not shipped)

41 deliberate breaks of the new rules (marker validity, known/foreign, edit time, load, mark,
settle, level, give-back on a switch, the merge's entry-by-entry and dropped-entry logic, restore
marking, first lists, emptied entries, the store's clock). A first run showed the shipped tests
caught 21 and missed 20, the rest being held only by the fuzz. A unit test was written for each
of the 20; all 41 are now caught (4 test files, 100 tests). None was unreachable.

Caveats on those tests: the "equal edit times move nothing" case needs equal edit times with
different stamps and content, which is contrived; the merge rules only show when the merge result
is read before any change settles it, since settling repeats part of the same work.

## Differential fuzz (scratch harnesses, not shipped)

Two independent harnesses written by two reviewers. Each simulates up to three devices and a
server, runs random sequences, and classes every seed as same, fixed, regression or mixed.

Actions: edit an entry (plates, dumbbells incl. "none", stack weights, bars), switch gym, add a
gym, copy a gym's inventory, reorder, an unrelated change, sync (pull, push, 409 merge), backup,
restore (replace, merge in, merge in with local; online and offline; a pre-1.4.4 backup),
sign-in merge, reset/clear, a second tab (fork, edit, switch, join), app upgrade mid-sequence.

Setups:
- All devices on the fix: one and two edits per round, skewed clocks, coarse clocks, several
  gyms, gyms with different lists, copy, kg/lb unit, first gym ever, tabs, sign-in, reset.
- Migration: profiles from before per-gym lists, the first change after the update being a
  switch, an edit or a restore.
- Mixed fleets: a 1.4.3 device (with and without stamped lists, upgrading mid-sequence), a
  1.4.6 device, and both together with a fixed device.
- Restores: one backup or several, taken at another gym, from another device.
- "all": everything at once.

Modes: with and without the sequences that only differ through 1.4.6's shared-copy leak
("mirror"), strict and unrestricted.

Provisional figures (before the latest fixes), 57,000 runs per mode:
- mirror cases excluded from the last step: 5,232 fixed, 25 regressions, 40 mixed
- strict: 7,719 fixed, 39 regressions, 42 mixed
- second harness: zero regressions in 11 of 20 setups, 26 regressions in the rest

## Reviewer repros

33 hand-written scenarios from the two reviews (`zz-r*.test.js`): all match or beat 1.4.6.
R1, R2, R5 fixed, R4 and R8 fixed outright, R9 keeps dumbbells but loses plates as 1.4.6 does.

## Edge cases found and what was done

1. A switch loads a stale list and restamps it, so it beats the other device's edit (the issue).
   Entries now say when they were edited and at which gym; a load keeps the edit time.
2. A whole-list merge drops an entry only one side has. The merge puts back an entry edited
   after the surviving list was last told about.
3. Another gym's entry leaking through the shared working copy. An entry marked for another gym
   is not given to this one.
4. Ping-pong between two devices from key order alone (present in 1.4.6). Lists are compared
   without regard to key order.
5. Ping-pong when both copies say the same but with different edit times. One rule decides.
6. A gym's first lists (migration fill) outvoting a real edit. Filled lists count as never
   edited; the gym in use adopts its entries' own stamps.
7. Unstamped entries from 1.4.3 being stamped by a load. Left alone.
8. A replacing restore undone by an older edit from another device. Restored lists are marked
   as edited at the restore.
9. A merge that keeps one side whole (sign-in, a backup merged in) while the device stood at
   another gym: the joined working copy belongs to the gym in use, as on 1.4.6.
10. An idle change rewriting a gym's list because the working copy lacked the marker, which
    counted as an edit and beat a real one. On a tie the gym's own entry stays and the working
    copy takes its marker.
11. Older apps and the server drop or restamp the marker. A marker only counts while its stamp
    matches the entry's, so such an entry is read as before.
12. An entry the gym's list hands to an empty working copy got a fresh stamp, as if edited. It
    now counts as loaded and keeps its edit time.
13. A 1.4.3 device that edits, switches gym, then updates: the gyms' first lists are made from
    entries from before gyms had their own, and an edit then was an edit of every gym. Those
    entries keep their edit time (a first version marked them "never edited" and lost the edit),
    and the gym left on that first switch gets its lists marked as its own.

14. Another gym's entry reaching a gym that has none under that key was removed from the working
    copy, and with nothing recording the removal an older copy of it came back on the next sync
    ("reappears after a clear"). It now stays as an emptied entry, the form the app already
    writes for "none listed" (`withDumbbells([])`, `withStack([])`, `{ on: false }`, plates
    without sizes), which every reader treats as absent.

15. A backup from before gyms had lists of their own, restored as a replace: its one list is put
    back at every gym at the restore, marked as edited then, not left to be filled in as first
    lists by the next change.

Harness change to note: the first harness counted an emptied entry at a gym "where it was never
set" as an entry appearing. `dumbbellsOf`, `stackOf`, `ownsNoDumbbells` and `ownsPlates` all read
an emptied entry as an absent one, so that check now treats the two alike.

Tried and rejected: marking the working copy's entries as the gym's own on every change, without
touching the gym's list. It removed 1.4.6's leak of a stale working copy into another gym, but a
1.4.6 device rewrites any working copy that differs from the gym's list, so the two never settle
(ping-pong) and regressions rose from about 26 to 151. Rule kept from it: the two copies are
never left differing by the marker alone.

## Latest figures (commit 90a10a237, full matrix)

| Mode | Runs | Fixed | Regressions | Mixed | Regressions before today |
|---|---|---|---|---|---|
| First harness, leak cases excluded from the last step | 57,000 | 5,320 | 11 | 34 | 25 |
| First harness, strict | 57,000 | 7,838 | 16 | 40 | 39 |
| First harness, unrestricted | 38,000 | 21,411 | 119 | 343 | 174 |
| Second harness | 30,000 | 4,739 | 9 | 25 | 26 |

The eight remaining all-updated seeds, traced one by one: none is a loss the fix causes.
- restore 1465, 792, restore1 556: oracle labels only. The oracle counts a merged-in union or the
  pre-1.4.4 fill as the user's choice; final values are the same in both versions (792, 556) or
  better with the fix (1465).
- restore 1241, hetrestore 1122: an entry with no marker (the fixtures were built by 1.4.6) still
  leaks into another gym, as in 1.4.6. 1.4.6 looks clean only because its idle devices never
  merge; with one unrelated change on them it leaks the same entries and more.
- bare 1357, 1387, 1429: entries with no stamp at all carry no marker, so nobody can say whose
  they are. In 1357 and 1387 1.4.6 loses a real edit instead (the #1723 bug); in 1429 it recovers
  only through a later switch winning an unstamped tie.

Residual to state in the PR: an entry from before the marker can still leak between gyms exactly
as in 1.4.6 until it is next edited or loaded. Also noted: after a pull, the fix's first change
on a device can settle content (levelling, markers), so that device pushes where 1.4.6 would not.

Priority agreed with Kris: zero regressions when every device is updated; mixed fleets best effort.

All devices updated, the five regression seeds, traced one by one:
- restore 122, restore1 1303, hetrestore 287: real, one cause. A backup from before 1.4.4 (no gym
  lists) replaced the profile; its one list became each gym's "first lists", which give way to
  any older entry another device still held, so a gym showed its pre-restore list or a mix.
  Fixed (case 15 below): all three now beat 1.4.6.
- restore1 908: not caused by the fix. A merged-in backup's gym list is not stamped as restored
  (same in 1.4.6); 1.4.6 only keeps it because a later switch restamps the list, the very
  behaviour #1723 is about. Without the two switches both lose it the same way.
- tabs 659: not caused by the fix. A stale tab's entry reaches another gym in both; 1.4.6 then
  hides it only because a clear made at a different gym leaks in and wins. Without the clear both
  fail the same way.

Mixed seeds (the fix loses one entry and wins others in the same run): restore 404, 97, 792,
restore1 402, 307, tabs 590, signin 55, 461, 265. The sign-in ones are 1.4.6 keeping an edit only
because another gym's entry of the same key leaked into the gym.

Mixed fleets, still a regression: a 1.4.3 device with unstamped lists (bare143 51, 86, 277, 388,
het143 90, 28), a 1.4.6 device (mixed 489, 642, 1290, all 144, 320, 733).

## Still open

- Follow-up candidate (both versions): a merged-in backup's gym lists are not stamped as restored.
- Bars: unit tests and mutation entries, then the whole matrix and the Linux run again.
- Full suite on Windows, Linux run in WSL (wider gym/sync/store tests and typecheck pass).
- Full-size matrix (57,000 runs per mode) on the final code.

## Bars (second commit, ef0d67f98)

"Your bars" (`barDefaults`) is one value with one stamp, so its marker sits beside it: `barsAt`
on the profile (`[stamp, editedAt, gymId]`) and on each gym (`[stamp, editedAt]`), counting only
while its stamp is the value's own. Same rules as the entries: a switch loads bars keeping the
gym's edit time; bars marked for another gym, or loaded stale, give way to the gym's own; a
switch away does not hand them to the gym being left; the merge puts a gym's later-edited bars
back. A gym that does not say when its bars were edited (first fill at migration, older app) is
read by its stamp as before, never as an edit time: a first version did the latter and lost real
edits during migration (about 20 new losses, gone after the correction).

Quick runs with bars against the run before them:
- Second harness, 30,000 runs: 5,038 fixed (was 4,739), 12 regressions (was 9), 29 mixed.
- First harness, strict, 17,400 runs: 2,993 fixed (was 2,729), 5 regressions (was 6), 20 mixed.
New with bars and still to classify: migrate 957 (all updated), one old143 and one mixed seed.

Linux run (WSL) on 90a10a237, before bars: same as 1.4.6 (5 settings-pages tests and
build-api-docs --check fail on both). To repeat on the final code.

## Final figures (commit a00aa88a1, lists and bars, full matrix)

| Mode | Runs | Fixed | Regressions | Mixed | Before bars (fixed / regressions) |
|---|---|---|---|---|---|
| First harness, leak cases excluded from the last step | 57,000 | 6,776 | 14 | 46 | 5,320 / 11 |
| First harness, strict | 57,000 | 9,061 | 19 | 52 | 7,838 / 16 |
| First harness, unrestricted | 38,000 | 23,401 | 132 | 467 | 21,411 / 119 |
| Second harness | 30,000 | 5,324 | 11 | 31 | 4,739 / 9 |

A gym's first bars now say when they were edited (as first lists do): migrate 957 is level with
1.4.6 and its neighbours 252 and 748 moved to fixed. Bars tests: 31 (28 from the bars pass, 3 for
first bars); mutation list 95 entries, 4 bars ones judged equivalent or marker-only (G29, G30,
G34, G43), not independently checked. Shipped test files: 4, 132 tests. Wider gym, sync and store
tests: 80 files, 795 tests; typecheck clean.

Not yet traced: the few regression seeds that are new with bars (bars clobbered with a 1.4.3 or
1.4.6 device in the fleet, and in some restore runs).

## Known limits (to state in the PR)

- The top-level merge is unchanged: a load stamp from a fixed device still beats a later edit
  from a 1.4.3 or 1.4.6 device. Mixed fleets are fixed between updated devices only.
- Sign-in and merge-in restores keep the preferred side as before.
- 1.4.6's shared-copy leak between devices at different gyms is narrowed, not removed.
