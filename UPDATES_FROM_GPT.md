# Bastion of the Three Seals: Terminology and Lore Update

Update the existing puzzle UI to reflect the established terminology and lore of the Aetherglow campaign setting. This is primarily a textual and thematic revision. Preserve all existing puzzle mechanics, starting configurations, valid solutions, constraints, and interactive behavior.

## Historical Context

The **Bastion of the Three Seals** is an ancient elven military fortification constructed over a millennium ago, before the unification of the elven nations into the Nazhor Aelman, when elven territory extended considerably farther north.

The installation represents an advanced example of ancient elven thaumic engineering, combining celestial resonance, geomantic energy, enchanted machinery, and protective enchantments.

Its three seals are interconnected defensive systems rather than three literal physical barriers. The central temple houses their control mechanisms, while the defensive infrastructure extends throughout the surrounding mountain pass.

## Updated Terminology

Use the following terminology wherever applicable in UI labels, tooltips, descriptions, status messages, and other player-facing text.

| Component or Function | Preferred Terminology |
|---|---|
| Entire fortification | Bastion of the Three Seals |
| Central temple | Temple of the Three Seals |
| First control system | Watcher's Seal |
| Second control system | Warden's Seal |
| Third control system | Sentinel's Seal |
| Watcher's celestial energy system | Celestial Resonance Array |
| Early warning and detection system | Farwatch Array |
| Anti-concealment system | Lamps of Revelation |
| Warden's protective barrier | Warden's Aegis |
| Western physical gate | Warden's Gate |
| Sentinel's energy source | Geomantic Reservoir |
| Sentinel's power distribution system | Geomantic Conduit Network |
| Guardian pressure plates | Guardian Shunts |
| Eastern physical gate | Sentinel's Gate |
| Permanent gate closure mechanism | Eternal Seal |
| Catastrophic emergency contingency / plasma vent | The Final Edict |
| Cold-iron safing / dormant configuration | Severance Configuration |
| Magical energy | Thaumic Energy |
| Magical energy flow | Thaumic Flux |
| Magical engineering | Thaumic Engineering |

## Seal Descriptions

### The Watcher's Seal

*Let no enemy pass unseen.*

The Bastion's observation, detection, and targeting system. Its Celestial Resonance Array harnesses ambient celestial thaumic energy, directing it toward specialized defensive subsystems.

The Watcher allows the garrison to observe distant approaches, reveal concealed threats, and provide targeting information to defensive emplacements.

Its available resonance channels are limited, requiring operators to prioritize active subsystems according to battlefield conditions.

### The Warden's Seal

*Let no innocent suffer through haste.*

The Bastion's primary defensive control mechanism, governing the operation of the Warden's Gate and its associated protective enchantments.

Its glyph alignments and mechanical dampers regulate the safe and efficient operation of the ancient defensive machinery. Improper configurations may place considerable strain upon the structure.

### The Sentinel's Seal

*Let no guardian abandon their charge.*

The Bastion's primary energy distribution mechanism. It draws upon a geographically anchored subterranean Geomantic Reservoir, directing its energy through an interconnected network of enchanted conduits.

Its available energy must be distributed strategically between defensive emplacements, gate mechanisms, and other subsystems.

The Sentinel also governs the Bastion's irreversible emergency contingencies.

## Emergency Contingencies

### The Eternal Seal

An irreversible emergency closure mechanism that sacrifices the Sentinel's Gate's geomantic articulation enchantments, permanently binding the gate to the surrounding bedrock.

The resulting barrier effectively becomes an extension of the mountain itself. Reopening the passage would require extensive excavation or reconstruction of the original enchantments.

### The Final Edict

The Bastion's ultimate contingency, intended to be invoked only when conventional defense is no longer possible.

Rather than functioning as a conventional weapon, the Final Edict deliberately ruptures the containment enchantments of the Geomantic Reservoir, releasing immense quantities of geothermal heat and uncontrolled thaumic energy into the enclosed mountain pass.

Activation destroys much of the Bastion's defensive infrastructure and renders the passage impassable through collapsed, fused, and vitrified stone.

The Final Edict is irreversible, geographically dependent, and inherently destructive to the installation itself. It possesses no inherent protection against friendly casualties.

### The Severance Configuration

The dormant configuration in which the Bastion was originally discovered. Its energy conduits were deliberately disconnected by the departing garrison to prevent accidental activation or uncontrolled accumulation of thaumic energy.

Cold iron is not an established universal magical suppressant in this setting, so descriptions should not attribute the dormant state to such a property.

## Writing and Presentation Guidelines

- Favor formal, archaic military and arcane terminology.
- Present the mechanisms as sophisticated ancient elven thaumic engineering, rather than modern technology with magical aesthetics.
- Prefer terms such as resonance, attunement, alignment, conduits, reservoirs, enchantments, wards, and thaumic flux.
- Avoid overtly modern terminology such as plasma weapons, electronic circuits, or reactor cores in player-facing descriptions.
- Ordinary mechanical terminology, such as gears, dampers, rams, and pressure plates, remains appropriate.
- Treat the consoles as operational control mechanisms rather than conventional puzzles with a single correct solution.
- The Watcher and Sentinel require ongoing strategic reconfiguration. The Warden can achieve optimal alignment.
- Preserve the existing three-part oath and its association with the respective seals.
- Do not introduce new mechanical effects or alter existing functionality to accommodate these descriptions.

## Implementation Scope

Update player-facing labels, headings, descriptions, tooltips, notifications, warnings, and explanatory text. Internal identifiers may remain unchanged wherever renaming them would introduce unnecessary refactoring or regression risk.

Where existing terminology does not have an explicit replacement above, retain it if it is consistent with the established aesthetic and lore.

Do not modify puzzle logic, resource constraints, timing, valid configurations, or existing subsystem effects as part of this update.