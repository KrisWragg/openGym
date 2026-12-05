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

The regression seeds new with bars are traced in "Second pass" below.

## Known limits (to state in the PR)

- The top-level merge is unchanged: a load stamp from a fixed device still beats a later edit
  from a 1.4.3 or 1.4.6 device. Mixed fleets are fixed between updated devices only.
- Sign-in and merge-in restores keep the preferred side as before.
- 1.4.6's shared-copy leak between devices at different gyms is narrowed, not removed.

## Second pass (Linux container, from a00aa88a1 / scratch tip 6f9e1da83)

### Baseline

The full matrix run again on the untouched tip gives the same figures as the table above:
14 / 19 / 132 / 11 regressions (fixed 6,776 / 9,061 / 23,401 / 5,324). Results kept in
`zz-tools/base/`. `zz-tools/matrix-par.sh` runs the four modes side by side (about 70 minutes on
4 cores).

How to read a seed: a seed belongs to a harness, a mode and a setup. The first harness draws six
more steps when `NOMIRROR` is set, so `restore1 908` in the leak-excluded mode is not the sequence
`restore1 908` is in the unrestricted mode. "last" and "strict" draw the same sequence and differ
only in which steps the leak filter skips.

### Every regression seed, from the result files

The matrix files only name the first four seeds of a setup. `LIST=1` (new, both harnesses) writes
a `SEED` line for every regression and mixed seed; `zz-tools/list.sh` runs it for the setups that
have any. The full list for a00aa88a1 is `zz-tools/seeds-a00aa88a.txt` (mode, setup, seed, class,
leak flag, what only the fix fails, what only 1.4.6 fails).

`zz-tools/auto.sh` minimises a seed and then drops each remaining step in turn, saying whether
1.4.6 then fails the very entry only the fix failed. Where it does, 1.4.6 was right through that
one step and not by a rule. Output for all 44 seeds below: `zz-tools/auto-a00aa88a.txt`.
`zz-tools/drop.sh` drops chosen steps of a minimised seed.

Clean regressions (the leak filter on), 44 lines, 31 different sequences. "AU" = every device
updated, "MF" = a 1.4.3 or 1.4.6 device in the fleet.

| Harness, mode | Setup seed | Fleet | What the fix fails | Class | Evidence |
|---|---|---|---|---|---|
| 1 last, strict | old143 866 | MF | bars of g0 overwritten | accident | A 1.4.3 device edits the bars, switches gym, edits again: both versions give the second edit to the gym it left. 1.4.6 keeps the first only because another device pulled between the two edits and settled later, with a newer stamp. Without that pull (sync.1) both fail alike. |
| 1 last, strict; 2 | restore1 908 | AU | restored list lost | accident | A backup merged in is not stamped as restored (both versions). 1.4.6 keeps it only because two switches then restamp the stale list, the #1723 behaviour. Without the two switches both lose it (run without the leak filter, which otherwise skips the last edit). |
| 1 last | all 965 | MF | dumbbells "none" of g1 lost | real, mixed fleet | A 1.4.6 device switches to g1 stale and its list (newer stamp, no markers) drops the entry. 1.4.6 gets it back only through the working copy leaking it into g2 and back. With the fix the device at g2 holds an emptied entry under the same stamp, which a 1.4.6 device at g1 reads as g1's. Not cheap: a different stamp for the emptied entry brings back the ping-pong of case 14. |
| 1 last, strict | all 1052, hetall 1052 | MF | bars of g1 lost | accident | A 1.4.3 device deletes the gym in use and goes to g1 with the old gym's bars: both versions write them to g1. 1.4.6 then puts g1's back only because another device had switched to g1 and its load stamp is newer. Without that switch both fail (and six more entries with it). |
| 1 strict | all 555 | MF | bars of g0 lost | accident | Without sync.2, sync.1 or the last switch both fail alike. |
| 1 last | hetskew 44 | AU | bars of g2: 101 instead of 102 | accident | Two devices with slow clocks both stamp "highest seen + 1" and get the same stamp for two different edits. 1.4.6 escapes the tie only because an unrelated no-op change on a third device rewrote something and raised the highest stamp. Without that no-op both fail alike. |
| 1 last, strict | hetmixed 1202 | MF | stack m1 appears at g1 | accident | Without sync.2 1.4.6 shows the same entry there (and does not settle). |
| 1 strict | hetmixed 1096 | MF | stack m1 appears at g1 | accident | Without sync.0 1.4.6 shows the same entry (and does not settle). |
| 1 strict | hetrestore 1122 | AU | two entries appear at g2 | accident | Entries without a marker (fixture built by 1.4.6) leak as in 1.4.6, which looks clean only because its idle devices never merge. One unrelated change on d0 or d1 (tried at four positions each) and 1.4.6 shows the same two entries and a third. |
| 1 last, strict | bare 1429 | AU | plates and dumbbells of g0 | accident | Entries with no stamp at all. Without sync.2, the edit or the last switch both fail alike: 1.4.6 recovers through a later switch winning an unstamped tie. |
| 1 last, strict | bare143 51, 277, 388, 501, 918, 1009, 1114, 1351, 1369, 1485, 1494 | MF | one kg entry of g1 (or g0) | accident | A 1.4.3 device with unstamped lists. For each seed one step (a sync, a switch, an unrelated change or the upgrade) whose removal makes both fail alike; listed per seed in `auto-a00aa88a.txt`. |
| 2 | old143 360, mixed 360 | MF | bars of g0 overwritten | accident | Same sequence as old143 866. |
| 2 | mixed 489, 642, 1290 | MF | entries appear at a gym | accident | Without sync.1 (489), sync.0 (642), switch.0 or sync.0 (1290) 1.4.6 shows the same entries. |
| 2 | all 144, 320, 733 | MF | entries appear at a gym | accident | Without the clear (144, 320) or sync.0 (733) 1.4.6 shows the same entries. |
| 2 | restore 1241 | AU | stack m1 appears at g1 | accident | Without the edit, the backup or the restore 1.4.6 shows it too (an unmarked entry leaking, as in 1.4.6). |
| 2 | tabs 659 | AU | plates lb appear at g2 | accident | Without the clear made at another gym 1.4.6 shows it too. |

So with the leak filter on: no loss the fix causes with every device updated. One real loss in a
mixed fleet (all 965), left and documented.

Unrestricted mode: 132 regressions, every one flagged by the harness as a leak sequence (an edit
at one gym and a move to another on a device that had not seen it): 0 clean. 81 of them are in
setups with every device updated: first 67, migrate 2, baremig 2, restore 2, hetrestore 2 and one
each in core1coarse, reset, signin, restore1, hetskew, hettabs. A sample of 40 went through
`auto.sh` (`zz-tools/auto-free-sample.txt`):
- first (13 sampled, all one of two shapes). "edit, first gym on that device, first gym on
  another device": two devices each make their first gym without having synced. The fix gives
  each gym the lists of the device that made it. 1.4.6 hands the first device's edit to the
  second device's gym as well, through the shared working copy, and the oracle counts that as
  wanted (the edit was made before there was any gym). The other shape, "edit of the bars, first
  gym on another device, later edit of the bars on a third": the oracle freezes what the gym
  should have when the gym is made, the fix ends on the last edit, which is the better answer.
  Oracle artefact.
- migrate 989 and 593, baremig 989 and 593: a real loss, fixed (below).
- core1coarse 815, restore 162, restore1 9, signin 44, hetskew 832, hetrestore 332 and 360: one
  step whose removal makes both fail alike.
- restore 828, reset 197, hettabs 538: no single step; not traced further (leak sequences).

### Real losses found and fixed (both bars, every device updated)

16. The same bars set again later did not count as edited then (mutation entry G34, which was
    not equivalent). A gym's bars X written at stamp 3500 but edited at 2001, the same X set on
    another device at 3001, and Y set on a third at 2500: merged in one order the result was X,
    in another Y, an older edit over a newer one. The merge now takes the later edit time also
    where the contents are the same (as it already did for list entries). Matrix unchanged in
    every mode and setup (`zz-tools/g34/`).
17. The bars and their marker are separate fields, each merged by its own stamp. A marker written
    again over bars that stayed as they were (a switch between two gyms with the same bars) has
    the later stamp, so a merge could take one copy's bars and the other's marker. Either the
    marker no longer counted and another gym's bars passed for unmarked ones and were written to
    this gym (migrate 989: an edit of a gym's bars lost to a device that had switched to that
    gym without pulling, which 1.4.6 got right), or it counted and said its piece about the
    wrong bars (hetlong 19, seen while testing the first form of this fix). The marker that
    comes out of a merge is now always the one of the copy the bars came from, for the working
    copy and for each gym.

Both have unit tests in `gym-switch-stale-list.test.js` that fail without the change.

### Mutation entries G29, G30, G34, G43

None was equivalent.
- G29 (a gym's marker levelled when its bars came in with the change): observable. With no bars
  set at all, a gym's first bars are the built-in ones and still have to say "never edited";
  under the mutant the marker did not count and a device updating later put the built-in bars
  over an edit. Test: "nor when there were no bars set at all".
- G30 (a gym that says nothing is also healed in a merge): observable with clocks apart, where
  one copy's edit time is later than the other's stamp. Test: "a merge leaves a gym's bars alone
  where the copy that came through does not say".
- G34: a real defect, see 16. The entry now mutates the fixed line back.
- G43 (working copy healed when the contents are the same): observable one step later. The
  mutant re-labels another gym's bars as this gym's, and they then beat an edit of this gym's
  bars made by an app without the marker. Test: "another gym's bars in the working copy that
  match this gym's still say they are the other gym's".

New entries J1 to J9 cover rule 17.
