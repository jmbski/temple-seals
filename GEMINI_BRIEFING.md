# Temple of the Three Seals: Design Status Update

A summary of how the project has changed from the original design notes (the earlier `CLAUDE.md`). Lore, factions, geography and NPCs are **unchanged**. Only the console mechanics moved.

## Removed or dropped
- **Power diversion** between consoles: removed from the design and the code.
- **Sentinel hop/range attenuation:** gone. Only the cap on simultaneously powered conduits remains (currently 5, may rise to 6 after playtesting).
- **Sanctum Ward (+2 AC, necrotic/aberrant resistance) and Scalding Steam Vents:** both removed. They were replaced by the weapon power feeds below.
- **Watcher "lit receptor count" tiers:** replaced by distinct per-receptor effects. The old layout is kept as a LEGACY fallback.

## Console 1: Watcher (now a targeting system, not a power source)
- New 5x5 layout: emitter at west-center `(2,0)`, 45° splitters that split at most once per pass, and two unstable **hazard crystals**.
- If a beam strikes a hazard, the array **overloads** and **all four receptors go offline** until the beam is moved off it.
- Each corner receptor controls one subsystem:
  - **Truesight:** strips magical darkness, fog and invisibility.
  - **Ballista Targeting:** aims the ballistae.
  - **Counter-Battery Targeting:** locks onto siege beasts and casters.
  - **Early Warning:** exact enemy distance and arrival countdown.
- The ballista and counter-battery receptors **only aim**. They need Sentinel power to do anything (see "Combined defenses").

## Console 2: Warden (clarifications only)
- **12 sectors of 30°**, tuned in playtesting.
- **Haste Governor:** trips only when the *same primary flywheel* is pressed twice in a row, in either direction. Secondary rings moving as a side effect never count, and turning a different flywheel in between resets the check.

## Console 3: Sentinel (5x5 board, 5 outputs)
| Output | Role |
|---|---|
| Ballista Power Feed | Powers the cliffside ballistae. |
| Counter-Battery Power Feed | Powers the arcane counter-battery. |
| Eastern Lift-Rams | Standard gate seal: 2 rounds, reversible while powered. |
| Emergency Interlock | 1-round seal that **jams permanently**. |
| Plasma Vent | Doomsday: kills everything in the pass, friend and foe alike, and fuses the gate. It needs the Lift-Rams powered too. |

- The conduit cap means the party can't power everything at once and has to choose a posture.
- The board is untested in play. A random-walk solver at cap 5 reached singles, pairs and some triples, but never four outputs at once.

## New: Combined defenses (Sentinel power + Watcher targeting)
The ballistae and the counter-battery each need **both** a Sentinel power feed and a Watcher targeting receptor.

| Power | Targeting | Result |
|---|---|---|
| no | no | Offline |
| no | yes | **No power:** the firing solution is held but it can't fire |
| yes | no | **Blind fire:** reduced accuracy and no friend/foe sorting |
| yes | yes | **Fully online** |

- The app doesn't resolve combat. The war-room just shows each weapon's state and a **placeholder rules string**. All of it is plain text in one data table, so it's easy to swap.
- Placeholder rules, all acting on initiative 20:
  - **Ballistae, blind:** a d6 roll of 1-3 wastes the volley. Otherwise 20-ft radius, DC 13 Dex save, 4d10 force, and it can hit friendlies.
  - **Ballistae, full:** every volley lands. DC 15, 6d10 force, friendlies excluded.
  - **Counter-battery, blind:** one random Twisted creature takes 4d10 force (DC 13 Dex save for half).
  - **Counter-battery, full:** the DM picks a siege beast or thaumaturge. 8d10 force, DC 16 Dex save for half, and the target has disadvantage on its next concentration check.
- The intent is to treat each army as something between a large creature and an environmental factor. The party handles critical enemies in individual fights.

## Open questions for the next design pass
1. **Mass-battle mechanics:** how armies, volleys and sieges are represented. This should replace the placeholder strings.
2. **Is "targeting but no power" a dead state?** Or should crews fire manually at some penalty?
3. **Replacing the lost defenses:** the Sanctum Ward and Steam Vents ideas are gone. Does anything need to fill the "protect the temple's interior" or "area denial" niche?
4. **Sentinel output behavior:**
   - A gate stays closed even if its output later loses power.
   - A Retract button for the standard seal (not in the original notes).
   - The Plasma Vent needs the standard Lift-Rams, not the Emergency Interlock.
   - Is the 2-round and 1-round closure timing still right?
5. **Warden damper collisions:** they only change the reported outcome when the gate drops. They don't block the drop.
6. **Placeholder audio:** the overload and emergency-seal sound cues reuse existing samples.