# CLAUDE.md — Temple of the Three Seals (D&D Encounter Web App)

## 1. Project Purpose & Design Philosophy
This application is a real-time, multiplayer web tool for a D&D 5e (2024) campaign session. It represents the **ancient control consoles** inside a mountain-pass fortress temple that the party is attempting to reactivate before an enemy reinforcement army marches through.

### Core Design Pillars
* **Military Hardware, Not Arbitrary Puzzles:** The three consoles are functional, 1,000-year-old military engineering systems built by an ancient elvish empire—not whimsical wizard riddles. They lack an operator's manual, and the party only has a traditional military oath whose lines served as **safety mnemonics** for the original garrison operators.
* **No Binary "Solved" State:** Consoles do **not** have a binary `solved` flag. Instead, each console powers subsystems incrementally based on current alignment/routing, allowing partial operation, risky premature activation, and mid-battle reconfiguration.
* **Independent Consoles:** Each console controls its own native defensive hardware. (An earlier "Emergency Power Routing" idea, cannibalizing Watcher/Warden power into the Sentinel, was **ruled out and removed from the code**; do not reintroduce `powerDiverted`.)
* **Turn-Based Action Economy:** Connected players (`?player=Mike`, `?player=Mark`, `?player=Garrett`) have a limited action budget per round (`actionsPerTurn`), synchronized via a FastAPI WebSocket backend (`main.py`). Connecting with `?dm=true` or `?player=DM` unlocks DM administrative controls (advancing turns, resetting actions, resetting boards).

---

## 2. Campaign Lore, Geography & Strategic Stakes

### Factions & Organizations
* **Nàzhor Aêlman (The Ancient Alliance):** An ancient, primarily elvish empire that built this mountain fortress over 1,000 years ago when its borders extended into the western mountains.
* **Sharnêvai / The Sharnivan Army:** A large collection of vassal states under the Ancient Alliance (humans, hobgoblins, and other humanoid races). Currently fighting a desperate defensive war against the invading forces.
* **The Black Banner Auxiliaries:** An elite, proven military unit (~200–300 troops) within the Sharnivan Army. The party previously served in the Provisional Irregulars and earned promotion into the Black Banners before being recruited by the Argent Council.
* **The Argent Council:** A secretive, powerful, politically independent order of high-level operatives (inspired by the Aes Sedai of *Wheel of Time*, but open to all classes/genders) who handle existential threats regular armies cannot.
* **The Party's Role:** The PCs serve as the field retinue to **Arbiter-Errant Sigismund** (an initiated operative of the Argent Council), dispatched specifically to reactivate this ancient temple fortress.
  * **Mike:** Controls a Paladin and a Wizard.
  * **Mark:** Controls a Fighter and a Rogue.
  * **Garrett:** Controls a Cleric and a Shadow-focused Fighter/Monk.
* **The Twisted:** The corrupted armies of an evil demigod residing far to the west beyond the mountains. His madness warps living creatures into mutated humanoids or monstrous aberrations, bolstered by massive hosts of undead raised from razed settlements.

### Geography & Timeline of the Battle
* **The Mountain Range:** Over 100 miles wide (west-to-east). The temple sits inside a vital pass at the southeastern corner of the range, roughly **10–15 miles inside Twisted-held territory**.
* **Ironfield Tower:** The northernmost fortress of the Sharnivan/Alliance borderlands, located ~35 miles southeast of the mountain pass exit. Currently besieged by ~15,000 Twisted soldiers/aberrations and ~20,000 undead.
* **Mulboram River Valley:** Extends north along the eastern edge of the mountains (nearest dwarven city is ~100 miles upriver from Ironfield), currently under siege/containment by Twisted forces.
* **The Strategic Objective:** A 20,000-strong main Sharnivan relief army will arrive at Ironfield Tower in **2–3 days**—just enough strength to break the current siege. However, a massive **Twisted reinforcement column** is marching east through this mountain pass. The party must seal the pass to prevent these reinforcements from reaching Ironfield in time to overwhelm the relief army.

---

## 3. Fortress Layout, The Airlock Dilemma & Key NPCs

### True Physical Layout (The Schematic Twist)
The Argent Council's 1,000-year-old salvaged sketch map incorrectly showed the central seal *east* of the temple. In reality, carved stone schematics inside the temple reveal that the temple sits **between** the Central and Eastern seals (forming a defensive airlock oriented against threats from the west):
1. **West (~1 mile west of temple):** **The Watcher's Seal** (Optical/Arcane detection & targeting array; does not physically block movement).
2. **Center (Directly west of the temple entrance):** **The Warden's Seal** (Heavy hydraulic stone monolith & gatehouse defenses).
3. **East (~1 mile east of temple):** **The Sentinel's Seal** (Massive failsafe monolith & geothermal scorched-earth array that seals the pass completely).

### The Moral & Tactical Dilemma (Allied Recon Force)
* **Captain Edrik Vane:** A gruff, blunt, grizzled human scout captain of the Black Banner Auxiliaries whom the party knows and fought alongside previously.
* **Mulboram Dwarven Sappers:** A band of dwarven deep-miners/engineers who escaped collapsed subterranean tunnels days earlier, linked up with Edrik's recon detachment behind enemy lines, and used sapping charges to harass and slow the Twisted column.
* **The Gatehouse Crisis:** Edrik Vane, ~30 battered Black Banner scouts, and ~12 dwarven sappers are sprinting east down the pass ahead of Twisted warg-riders and fast aberrations. Activating the Watcher's array reveals them closing on the temple. The party must decide how long to hold off dropping **The Warden's Seal** to let Edrik's team reach safety inside the temple without letting the Twisted vanguard breach the doors.
* **The "Thermopylae" Climax:** **Maelin Vaust** (an aloof, academic yet field-hardened half-elf thaumic specialist of the Black Banners) is marching the remaining **~300 Black Banner Auxiliaries** up from the east to hold the narrow 20-man-wide canyon throat alongside the party while the seals charge and hold back the Twisted host.

---

## 4. The Three Consoles & Military Oath Mnemonics

### Console 1: The Watcher's Seal (Targeting & Reconnaissance Array)

***Original deprecated Watcher design kept here for legacy/posterity sake***

* **Oath Mnemonic:** *"Let no enemy pass unseen."*
* **Engineering Function:** Reflects concentrated starlight/planar ring energy from a central emitter across a 5x5 optical chamber using rotatable mirrors and beam splitters to illuminate 4 corner crystal receptors (`0` to `4` lit).
* **Incremental Subsystems (by Lit Receptors):**
  * **1 Lit (Perimeter Watch):** Astral sensors reveal exact enemy distance and arrival countdown in the pass.
  * **2 Lit (True-Sight Floodlights):** Strips magical darkness, fog, and invisibility across the canyon floor.
  * **3 Lit (Artillery Telemetry):** Links targeting prisms to surviving cliffside ballistae/runic mortars (granting Advantage / automated end-of-round volley fire).
  * **4 Lit (Counter-Battery Lock):** Full Western detection field + precision orbital-angle fire capable of sniping siege beasts and dark thaumaturges.

***End of deprecated legacy section for Console 1***

### Console 1: The Watcher's Seal (Optical Targeting & Reconnaissance Array)

***Current design for Console 1/Watcher Puzzle***

* **Oath Mnemonic:** *"Let no enemy pass unseen."*
* **Engineering Function:** Reflects concentrated starlight/planar ring energy from a West-center emitter `(2,0)` across a 5x5 optical chamber using rotatable mirrors and 45° prisms to illuminate 4 corner crystal receptors (`0,0`, `0,4`, `4,0`, `4,4`).
* **Raycasting & Anti-Clutter Rules:**
  * **Single-Split Prisms:** Each `SPLITTER` cell can split a beam **at most once per raycast pass** (track a `Set<GridCell>` of triggered splitters during `recalculateRays()`). If a bounced ray re-enters an already-triggered splitter, it terminates or passes without re-splitting to prevent exponential beam loops.
  * **Clean Geometry:** Default splitters use `splitAngle = 45` (`±45°` split) and `passThrough = false`, with `MAX_DEPTH` capped around `8–10`.
* **Unstable Resonance Hazards (`type: 'HAZARD'`):**
  * The grid contains unstable resonance crystals (e.g., `(0,2)` and `(2,4)`).
  * If any beam strikes a `HAZARD` cell during `recalculateRays()`, set `arrayOverloaded = true` (and `cell.lit = true` on the struck hazard for visual feedback).
  * **Overload Consequence:** While `arrayOverloaded` is `true`, **all 4 receptor outputs are suppressed/offline** (even if a beam also touches a receptor) until the beam is rotated off the hazard, and the War-Room displays an overload warning.
* **Distinct Tactical Receptors (`receptorId: WatcherReceptorId`):**
  Instead of generic tier counts, each corner receptor controls a specific battlefield subsystem when lit (and when `!arrayOverloaded`):
  1. **`TRUESIGHT_ARRAY` `(0, 0)` — Astral Floodlights:** Strips magical darkness, fog, and invisibility across the canyon floor.
  2. **`BALLISTA_LINK` `(0, 4)` — Cliffside Ballista Telemetry:** Supplies firing solutions to the cliffside heavy ballistae. **Targeting only:** the Sentinel's `BALLISTA_POWER` must power them; without this link they fire blind.
  3. **`COUNTER_BATTERY` `(4, 0)` — Arcane Counter-Battery:** Supplies a target lock on Twisted siege beasts and dark thaumaturges. **Targeting only:** needs the Sentinel's `COUNTER_BATTERY_POWER`; without this link the battery fires blind.
  4. **`EARLY_WARNING` `(4, 4)` — Vanguard Rangefinder:** Reveals exact enemy distance and arrival countdown for Edrik Vane's scouts and Twisted outriders.
* **Cross-Component Ripple Requirements (for Claude Code):**
  * **`watcher.ts` / `watcher.html` / `watcher.css`:** Render `HAZARD` cells with a distinct unstable crystal style (pulsing red/magenta glow when struck), track `arrayOverloaded` as a computed/signal property, enforce single-split-per-pass in `recalculateRays()`, and display `receptorId` labels on corner receptors.
  * **`war-room.ts` / `war-room.html`:** Replace numeric Watcher tier checks (`watcherEffectiveTier() >= 1..4`) with active-receptor lookups (`activeWatcherReceptors(): Set<WatcherReceptorId>`), returning an empty set whenever `watcherOverloaded` is true, and show an overload alert banner if a hazard is struck.
  * **`SoundService`:** Play a distinct warning/zap cue when `arrayOverloaded` transitions from `false` to `true`.

### Console 2: The Warden's Seal (Celestial Rangefinder & Gatehouse Interlock)
* **Oath Mnemonic:** *"Let no innocent suffer through haste."*
* **Engineering Function:** A **12-sector (`30°`)** coupled concentric gear-train calibrated to the world's prominent **planetary ring**. Rotating one flywheel shifts coupled rings at asymmetric ratios and moves independent **Hydraulic Damper Pins** at differential rates.
* **Safety Mechanics:**
  * **Haste Governor:** Pressing either rotate button of the *same* flywheel twice **in a row** (any direction, e.g. CW then CCW) trips its centrifugal governor, jamming that flywheel for the rest of the round. It watches player *inputs* only: coupled rings that move as a side effect never count, and turning a different flywheel in between resets the check.
  * **Damper Pin Collisions:** If two amber Damper Pins occupy the same `30°` sector when the gate is dropped, hydraulic pressure spikes and causes a destructive backfire shockwave in the gatehouse.
* **Incremental Subsystems (by Aligned Blue Azimuth Glyphs at North `0°`):**
  * **1 Aligned (Arcane Turrets Mk I):** Awakens golem-core pivot wands along the gatehouse wall (*Magic Missile* volleys).
  * **2 Aligned (Turrets Mk II & Automaton Sentries):** Upgrades turrets to *Scorching Ray* sweepers and activates 3 ancient bronze sentinel automatons to reinforce the shield-wall.
  * **3 Aligned (Monolith Clutch Ready):** Unlocks instant 1-round closure of the central Warden barrier (fewer aligned glyphs require `4 - aligned` rounds to descend, leaving gaps for fast enemies).

### Console 3: The Sentinel's Seal (Geothermal Capacitor Switchboard)
* **Oath Mnemonic:** *"Let no guardian abandon their charge."*
* **Engineering Function:** A floor-track switchboard (currently **5x5**; the size is defined by the active layout, see Section 6) (**Severance Configuration**: the departing garrison deliberately disconnected the conduits to prevent accidental activation or uncontrolled thaumic buildup. Cold iron is *not* an established magical suppressant in this setting, so never attribute the dormant state to it). Players slide heavy stone carriages along open tracks and rotate their recessed circular rune turntables (`90°` CW/CCW) to route geothermal current. Power is limited by a **cap on simultaneously energized conduit blocks** (`SENTINEL_LIMITS.maxPoweredConduits`, currently 5), **not** by hop distance; the earlier hop/attenuation-range idea was dropped.
* **Grounding Shunts ("Their Charge"):** Two spring-loaded **Shunt Plates** only conduct power onward while a living defender physically stands on them (`hasGuardian = true`), grounding lethal surge current.
* **Selectable Tactical Outputs (Switchboard Routing):** five outputs on the east edge. Which ones can be powered together is limited by the conduit cap, so the party must choose a posture.
  * **`BALLISTA_POWER` (Ballista Power Feed):** Powers the cliffside heavy ballistae. Without Watcher targeting (`BALLISTA_LINK`) they **fire blind**: reduced accuracy and no friend/foe sorting. Passive while powered.
  * **`COUNTER_BATTERY_POWER` (Counter-Battery Power Feed):** Powers the arcane counter-battery. Without Watcher targeting (`COUNTER_BATTERY`) it fires at random Twisted creatures. Passive while powered.
  * **`EASTERN_SEAL` (Eastern Lift-Rams, standard operation):** Lowers the Eastern monolith (1 mile east of the temple) over 2 rounds. Reversible: the rams can retract it while powered.
  * **`EMERGENCY_SEAL` (Emergency Interlock, emergency operation):** Slams the monolith shut in 1 round and **jams it permanently**; it can never be reopened from the console.
  * **`PLASMA_VENT` (Scorched Pass Overload, doomsday option):** Vents raw geothermal plasma into the 1-mile canyon pocket between the Warden and Sentinel seals, obliterating everything there with **zero IFF (friend and foe alike)** and permanently fusing the Eastern Seal shut. Firing it requires the Lift-Rams powered as well.

---

## 5. Tech Stack & Coding Conventions
* **Frontend:** Angular v22+ (standalone components, Angular Signals, `effect()` with `untracked()` for remote state hydration), Tailwind CSS, and `@openng/optimus-ui` (`Aura` theme preset in dark mode, `ToastModule` notifications, `<p-button>`).
* **Barrel Exports & Path Aliases:** TypeScript path aliases (`@app/models`, `@app/services`, `@app/components`) use `index.ts` barrel files.
* **Audio:** Native `HTMLAudioElement` managed via `SoundService` (`public/sounds/`), supporting preloading with MIME/HEAD validation, overlapping `.cloneNode()` playback, pitch scaling, and debounced pause/resume loops.
* **Backend:** Python 3.12+ with FastAPI, Pydantic v2 (`CommonModel` using `alias_generator=to_camel` and `model_dump(by_alias=True)`), and Uvicorn WebSockets (`/ws/temple`), packaged as a callable server class with rotating file logs for Supervisord deployment.

---

## 6. Implementation Status & Decision Log (kept current; the sections above are design intent)

### Settled decisions
* **No power diversion** between consoles (removed from models, sync service and backend).
* **No conduit range/hop concept** in the Sentinel; only the powered-conduit cap.
* **Warden uses 12 sectors** (30° each; backend validates `0..11`). Azimuth glyph alignment is "at sector 0".
* **Sanctum Ward and Steam Vents were removed.** The Sentinel's two non-gate outputs now power the Watcher-aimed heavy weapons (ballistae, counter-battery) instead; see "Combined defenses" below.

### Watcher implementation (new design, in progress)
* **Two layouts coexist.** `DEFAULT_WATCHER_CELLS` is the original **LEGACY** layout (all receptors `INCREMENTAL`, tiered by lit count). `STRATEGIC_WATCHER_CELLS` is the new **TACTICAL** layout (distinct `receptorId`s, two `HAZARD` crystals, 45° non-pass-through splitters, emitter at `(2,0)`). `ACTIVE_WATCHER_CELLS` in `consts.ts` picks which one a fresh/reset board seeds; flip it to fall back to the legacy puzzle.
* **Layout is auto-detected** from the grid by `detectWatcherLayout()` (TACTICAL if any receptor has a non-`INCREMENTAL` id). The Watcher tab, telemetry and war-room all branch on it, so either grid works end to end. A server that already holds a grid keeps it until the DM hits Reset Grid or a full reset.
* **Raycasting differences:** TACTICAL traces use single-split-per-pass splitters (a beam re-entering a triggered splitter terminates) and `WATCHER_TACTICAL_MAX_DEPTH = 10`. LEGACY keeps its original behavior and `WATCHER_MAX_DEPTH = 20`.
* **Overload state is synced:** `arrayOverloaded` lives in `TempleSyncState` / backend `TempleState` and is sent with every `INIT_WATCHER_IF_EMPTY` / `UPDATE_WATCHER`. Like receptor `lit` flags, it is only *committed* when a mirror is released, so mid-drag overloads are visible locally but not broadcast as official.
* **While overloaded:** `PuzzleTelemetryService.watcherLit` is 0, `activeWatcherReceptors()` is empty, the war-room shows an alert, and `SoundService` plays `arrayOverload` once on the false→true transition (placeholder sample for now).
* `WATCHER_RECEPTORS` (in `puzzle.model.ts`) is the single source of truth for receptor labels/descriptions, like `SENTINEL_OUTPUTS`.

### Open design items
* **Sentinel outputs are untested in play.** The 5-output design (ballista power, counter-battery power, standard seal, emergency seal, plasma vent) and its 5x5 board were checked only with an offline random-walk solver (cap 5: singles, pairs, some triples reachable, never four at once). Tune `SENTINEL_LIMITS.maxPoweredConduits` and the layout during playtesting.
* Warden damper collisions only affect the reported gate-drop outcome; they don't block the drop.


### Combined defenses (Sentinel power + Watcher targeting)
* The **Watcher aims, the Sentinel powers.** Ballistae and the counter-battery each need a Sentinel output (`BALLISTA_POWER`, `COUNTER_BATTERY_POWER`) *and* a Watcher receptor (`BALLISTA_LINK`, `COUNTER_BATTERY`). Either side can be active alone, but it takes both for full effect.
* **States** (`CombinedDefenseState`): `OFFLINE`; `TARGETING_ONLY` (solution held, no power, cannot fire); `BLIND_FIRE` (powered, untargeted: reduced accuracy / no friend-foe sorting); `FULL`. `TARGETING_ONLY` is an assumption, not yet confirmed as design.
* `COMBINED_DEFENSES` in `puzzle.model.ts` is the single source of truth: pairing, and a **placeholder rules string per state** shown in the war-room's "Heavy Weapons" card. The app does not resolve combat; the strings are plain text meant to be swapped once the mass-battle mechanics are designed (armies are treated as something between a big creature and an environmental factor, with the party handling critical enemies in individual fights).
* LEGACY Watcher layout maps to targeting via tier (`legacyTier`: 3 = ballistae, 4 = counter-battery).

### Sentinel implementation notes
* **Board size is data, not CSS.** A `SentinelLayout` (`size` + cell definitions, in `consts.ts`) describes a board; `ACTIVE_SENTINEL_LAYOUT` picks the one a fresh/reset board is built from. The component reads sizes from the grid itself, and the template binds `--grid-size` so the CSS grid and tile size adapt. To resize the board, write a new layout (`validateSentinelLayout()` warns about out-of-bounds/duplicate cells or a missing source) and point `ACTIVE_SENTINEL_LAYOUT` at it. `LEGACY_SENTINEL_LAYOUT` is the old 4x4 three-output board.
* **Outputs shown in the war-room and tab badge are derived from the grid** (`sentinelBoardOutputIds`), so a board with fewer outputs just shows fewer.
* **War-room commands:** Seal (needs `EASTERN_SEAL` online), Retract (same, only if not jammed), Emergency Seal (needs `EMERGENCY_SEAL`), Vent Plasma (needs `EASTERN_SEAL` + `PLASMA_VENT`). All need every shunt grounded. State lives in `DefenseDeploymentState` (`sentinelSealed`, `emergencySealed`, `cataclysmTriggered`). Steam Vents and Sanctum Ward are passive: "active" simply means the output is online.



***New update from Gemini***

### Fortress Architecture & Barrier Mechanics (Finalized)
The temple sits inside a narrow cleft off the side of a heavily traveled mountain pass, disguised for 1,000 years by natural erosion and living-rock camouflage:
* **The Warden's Seal (Cliff-Face Stone Leaves + Astral Aegis Canopy):**
  * **Lower Wall:** Two colossal, natural-rock-faced granite leaves slide horizontally out of concealed slots in the north and south canyon walls on hydraulic tracks, locking together across the gorge (`100 HP`, `Damage Threshold 15`).
  * **Upper Shield (Astral Aegis):** Aligned to the world's **planetary ring**, emitter ribs atop the stone leaves project an overhead dome of golden astral force from cliff to cliff. While active (`Wall HP > 50`), it shields defending shifts from indirect siege fire and massed enemy area spells (*Fireball*, etc.). Heavy magical bombardment against the Aegis can back-feed power surges into the temple's conduits.
* **The Eastern Seal (Subterranean Lift-Gate):**
  * **Eastern Lift-Rams (2 Rounds, Reversible):** Parts a hidden fissure in the eastern roadbed and raises a basalt-and-adamantine barrier out of the bedrock trench into cliff-wall grooves.
  * **Emergency Interlock (1 Round, Permanent):** Fires the rams at full unthrottled geothermal pressure, slamming the slab upward with enough kinetic heat to **friction-weld the gate to the cliff walls** while shearing and burning out the lift mechanisms permanently.
  * **Plasma Vent (Doomsday):** Uses the raised Eastern Gate as a backstop and vents lethal geothermal plasma across the 1-mile canyon pocket between Warden and Sentinel, obliterating friend and foe alike and vitrifying the pass shut.
### Barrier wording implementation notes (Claude)
* The Gemini addendum above is implemented as **wording only**; no combat or wall-HP state is tracked. War-room and console text now says "stone leaves" (Warden) and describes the Eastern slab, Emergency Interlock weld and Plasma Vent backstop per the addendum.
* `WARDEN_WALL` in `puzzle.model.ts` holds the placeholder wall stats (100 HP, Damage Threshold 15), the Aegis HP floor (50) and `aegisMinTier` (**2 aligned glyphs, an assumed baseline, tune freely**). The Astral Aegis appears as a Warden perk in the war-room and goes active at that tier.


### Terminology pass (from ChatGPT's lore review; UPDATES_FROM_GPT.md)
Player-facing text only; internal identifiers (`PLASMA_VENT`, `EMERGENCY_SEAL`, `EASTERN_SEAL`, `TRUESIGHT_ARRAY`, `EARLY_WARNING`, `cataclysmTriggered`, etc.) are unchanged. No mechanics changed.
* **Names:** the whole fortification is the **Bastion of the Three Seals**; the central building is the **Temple of the Three Seals**. Watcher = **Celestial Resonance Array**; early-warning receptor = **Farwatch Array**; truesight receptor = **Lamps of Revelation**; Warden's barrier = **Warden's Aegis** (replaces "Astral Aegis"); western gate = **Warden's Gate**; eastern gate = **Sentinel's Gate**; Sentinel source = **Geomantic Reservoir**; distribution = **Geomantic Conduit Network**; pressure plates = **Guardian Shunts**; `EMERGENCY_SEAL` = **The Eternal Seal**; `PLASMA_VENT` = **The Final Edict**; dormant state = **Severance Configuration**; magical energy/flow/engineering = **Thaumic Energy / Flux / Engineering**.
* **Eternal Seal:** sacrifices the Sentinel's Gate's geomantic articulation enchantments and binds it to the bedrock (replaces Gemini's "friction-weld and burn out the rams" wording).
* **Final Edict:** ruptures the Geomantic Reservoir's containment enchantments, releasing geothermal heat and thaumic energy into the pass; destroys much of the Bastion's defenses, leaves the pass collapsed/fused/vitrified, irreversible, no IFF. Do not use "plasma" in player-facing text.
* **Style:** formal, archaic military/arcane wording (resonance, attunement, conduits, reservoirs, wards, thaumic flux); no modern terms like circuits or reactors. Mechanical terms (gears, dampers, rams, pressure plates) are fine. Oaths unchanged.
* Sections 1-4 above still use the older names (Plasma Vent, Emergency Interlock, Astral Aegis, Cold-Iron Safing); treat the list above as authoritative where they differ.

### Deployment notes
* `seals-server` (`seals_backend.main:main`) binds the Unix socket `/home/magmek/run/temple-seals.sock` by default (`/run/gunicorn` isn't auto-created on the server); `--local`/`-l` runs on TCP (`--port`, default 5050) for development. Single process only (in-memory game state).
* **Persistence:** `StateManager` (`state.py`) stores the whole `TempleState` as one camelCase snapshot in a named diskcache slot under `user_state_path`. `ConnectionManager.broadcast_state()` saves on every mutation and the state is restored on startup. `--state-name`, `--state-file` (seeds an empty slot only) and `--force-from-file` control it.
* `deployment/` holds the nginx server block, supervisor program and step list for the web server (modeled on the `magmek_site` repo's `deployment/`). The Angular build goes in `/var/www/temple-seals`. The frontend derives its WebSocket URL from the page host (`/ws/temple`), so it needs its own hostname rather than a sub-path.
