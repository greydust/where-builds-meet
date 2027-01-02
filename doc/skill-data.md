# Skill and combat-effect data

A skill with `hideFromRotationEditor: true` is omitted from the rotation skill picker. Existing rotation steps still resolve the skill by ID.

Give mutually exclusive skill variants the same `branchGroup`. The rotation
editor allows only one skill ID per group across the entire rotation, including
preparation. Full casts and cancel shortcuts share the same underlying ID.
Replacing or deleting the last cast frees the choice. The editor flags later
conflicting casts in existing rotations and preserves their steps for repair.
Cooldown groups are independent of branch selection.

Solo Level 20–25 tables and martial-art ranks 16–21 are documented in
[progression provenance](solo-progression.md). Higher-level Inner Way
bonuses select one same-level source curve; alternate CN layers are not
summed and missing Global cells do not imply a zero bonus.

This document keeps authoring constraints, source exceptions, and unresolved
mechanics. The JSON is authoritative for implemented skill values, timing,
tier effects, and preset sequences. Do not repeat those records here or append
completed implementation history. Remove WIP notes when resolved; retain a
short explanation only when it prevents a likely misinterpretation.

## Source of truth

### Temporary enhanced Anxi soldier attunement exception

Global Snowbreak Spring (20801206) checks Frost-Clad Night T4 and Inner Passion
at skill start to select the enhanced Anxi Soldier (graphs 11, 18 and 19).
That soldier carries its own 40% base damage bonus. T6 also allows exhaustion
at hit time to enhance the player's Snowbreak Spring (graph 8). Neither
soldier variant inherits the player's hit-time modifier.

As reported by the user on November 17, 2026, enhanced Snowbreak Spring's
Anxi follow-up does not receive Snowparting Varied Combo attunement Boost in
game, while the ordinary soldier and the player's Snowbreak Spring do.
`snowpartingVariedComboBoost.effect.excludeTags` excludes only
`AnxiSoldierSnowbreakSpringEnhanced`. Keep its ordinary combat tags and its
40% base-damage modifier: the exception must not suppress other combat bonuses
or weapon penetration. The shared attunement matcher applies this exclusion to
damage and Boost comparisons without a skill-specific calculation branch.

This models an observed game bug, not an intended permanent mechanic. Remove
the exclusion once updated game data supports that the bug is fixed, and update
the damage expectations in `tests/strength-attunement.test.ts` and this note.
Do not infer a fix merely from a new export's existence. DPS snapshot changes
still require the normal review before refreshing accepted baselines.

Physical attack Food resolves `effectiveStat` Solo Level tables through the
shared progression resolver before character composition. The persisted `SimmeringFishSlices` selection uses the first matching
dish in descending Solo Level order, falling back to Clay Oven Flatbread
(+140/+280 at 17–18). Global Twin Immortals Stew at 19 and Jadescale Slices
at 20–21 both add +160/+320 (Global `wwm-consumables-food.json`, items
220016 and 220014, buff 109515). Higher tiers use CN values for Twin Immortals
Stew at 22–23 (+200/+400), Green Apple Wine at 24–25 (+240/+480), and
百岁炙菌 at 26–27 (+280/+560). The tooltip resolves the same effect table.
Food stays in the effective-stat stage rather than raw attack.

Startling Spring uses explicit `stackEffects` so charged damage and Endurance
cost both increase by 4% per stack. Ordinary effect lists are not implicitly
multiplied by stack count in the damage pipeline.

Umbrella's resistance-ignore talent uses projectile eligibility, including
Forsaken Fame's `JadebreakProjectile` tag. Its raw filter is 1005, unlike the
1006 filter used by Combo and Umbrella's critical-damage talent. Do not grant
FF those latter bonuses when applying the resistance ignore.

Each Strength Stab consumes one slide's finisher. Fleeting Trace can upgrade
a pending Slash to Stab. Prep slides do not supply a second slide on hit.

| Information                                           | Location                         |
| ----------------------------------------------------- | -------------------------------- |
| Castable, component, and triggered skills             | `data/skill/`                    |
| Periodic damage definitions                           | `data/dot/`                      |
| Player effects and target states                      | `data/buff/`, `data/debuff/`     |
| Cumulative Inner Way tiers                            | `data/innerway/`                 |
| Complete talent selection at each rank                | `data/martial-art/`              |
| Resource defaults, caps, and universal event gains    | `data/system.json`               |
| Cast-scoped resource rate overrides                   | `endurance` on the skill record  |
| Preset sequences, attachments, and encounter settings | `data/rotation/`                 |
| Practice target names, types, and attack patterns     | `data/boss.json`                 |
| Martial-art numeric IDs and persisted weapon IDs      | `data/official/profile-map.json` |
| Solo Level and talent rank selection                  | `data/breakthrough.json`         |

For formulas and runtime implementation, use the existing references:

- [Damage and healing formulas](damage-formula.md).
- [Stat stages and snapshots](stat-pipeline.md).
- [Event ordering, readiness, cutoff, and expected-state scheduling](rotation-event-loop.md).
- [Data registration and worker integration](system-architecture.md#adding-data).
- [Talent exceptions and deferred mechanics](martial-art-talent-audit.md).
- [Attunement scope](attunement-audit.md) and [weapon-set coverage](weapon-set-four-piece.md).
- [Preset DPS review gate](dps-snapshots.md) and [localization](localization.md).

The live `SkillRecord`, `EffectDefinition`, `RotationRecord`, and `RotationStep`
contracts are in [rotationTimeline.ts](../src/calculations/rotationTimeline.ts).
Use them instead of maintaining a second TypeScript schema in this document.

The Skills editor displays a read-only combined cast time from the shared subaction
expansion alongside the editable wrapper duration. Conditional combinations
select their base route against an empty combat state rather than summing mutually
exclusive branches, and are marked as combat-dependent. The Rotation editor displays
the resolved worker timeline duration. Composite rotation rows always show that
resolved total rather than offering an editable wrapper-duration field. Stored
step duration overrides remain intact; wrapper editing stays in the Skills editor.
Base totals exclude ping.

Boss Talent is a permanent global buff selected at 0% or 15%. Its `dmgBonus`
adds to the existing general damage bonus category; it has no target-type condition.

## Datamine interpretation

### Serene Breeze cooldown

Use 30 seconds across weapon swaps at max tier. In the Global 2026-12-21
datamine, `jianghu_skills[32].all_fight_skill` lists ten weapon actions.
Their `skill_cd` is 40 seconds and `bind_cd_skill_ids` links them.
Tiers 5 and 6 use passive 200130, which reduces each cooldown by 10 seconds
and replaces the earlier 5-second reduction from 200129. The generic
`fight_skill` record 20000104 has a separate 20-second value.

### Draught one-minute preset

The initial Draught combat definitions use the Normal level-100 coefficients
and authored hit/interrupt clocks from the confirmed export
`where-datas-mine-internal/export/whaledraft-confirmed/2026-11-06_21-48-04-839_+0000-HH96uF`.
The export remains a local reference, outside runtime imports. Collider clocks
are the export's nominal immediate-contact model, not client measurements.

Binge uses the shared resource pipeline, starts at the user-confirmed 60, and
caps at the source resource-151 maximum of 200. Quick Whaledraft grants 25, or
50 during Carouse, at 0.315s on the modeled dummy; its interrupt time is 0.68s.
This is Quick Drink 209020061. The modeled skill-driven drink requires the
readiness from Castlink or a supported Nightwick follow-up. Native Peakfall
20902101 and Peakfall - Jadeflush 20902103 grant Castlink readiness. Castlink
20902102 and Castlink - Jadeflush 20902104 attach the Whaledraft marker 200268
and Binge bonus 200266. The ordinary and held drinking action 20902006 and
light-attack Binge Marks are outside this route. In both dummy presets,
follow Nightwick – Tipsylay directly with Primepick, then Whaledraft.
Global HD 27bf9ab8 action 20902108 (timeline 117, graph 16, node 86) binds
buff 200260 to Tipsylay at +0.068s. Slot mode 7200230211 grants Primepick
for up to five seconds. The combo uses Tipsylay’s modeled 0.85s MOVEPOST.
Replacing Tipsylay with another main action, including ordinary Deflect,
removes the slot even if the timer has time left. A Perfect Dodge during
Tipsylay does not regrant it. Whether dodge timeline 119 changes recovery
remains unconfirmed.

Primepick installs
Quick Drink in slot 2 for its current action. Starting Reveldrift clears
that replacement even if the two-second accumulation buffs remain active.
Realmplay does not restore it. Source evidence comes from Global Normal
20902110 and the Global Lite al_driver.lua action callbacks (children 10, 24 and 15).
The simulator checks the accumulation mark, so the preset test separately
checks the next action. The checked-space
0.301s branch is not used by this preset. The full-meter check applies Deepdaze
at the grant timestamp with no additional delay, as confirmed by the user.
Inebriate starts at the source 50-percent resource threshold. Peakfall and
Castlink select their Jadeflush routes while Inebriate is active. Ordinary
Castlink uses the confirmed 0.733s recovery; Jadeflush has its own four-hit route.

Dragonquench's four explicit stages share the `Dragonquench - Inebriate`
damage-breakdown category. Each ordered stage, including Heavy 4 [Cancel], pays the configured input ping. This follows the user's 9 November 2026 timing decision and replaces the earlier ping exemption. Latency is an unscaled gap before cast start; animation and relative hit clocks still use the existing cast-time multipliers for
15% and 30% acceleration after completed cycles; the third cycle resets the
speed. Skyspeak T3 extends Deepdaze from five to ten seconds, and T1 changes the exit drain from 200 Binge to 140. A full-meter exit therefore
leaves 60; a 180-Binge exit leaves 40. Eonpour's PvE base-damage bonuses use `baseDMGBonus`,
separate from Category 1: 10% initially, 20% from T3, and 40% during Deepdaze
at T6. Native event 34 targets `SKILL.jm_numerial_ratio` through
`FORMULA_DATA_ADJ_TARGET[4]`; it changes the whole direct-hit multiplier, not
an ordinary additive damage bonus. Drunkslay records the resulting damage
without applying Eonpour again at settlement. Eonpour T6 triggers once per 60 seconds against an exhausted
boss via native tag 1125 (ordinary/enhanced Peakfall and Castlink), entering
Deepdaze or extending it by six seconds and applying the three
authored target marks. Drunkslay records eligible enhanced-hit damage during its mark. Reapplying
the mark with ordinary Hero's Blood or reaching its 20-second expiry settles 20% of the recorded damage
through the shared recording mechanism, with Wildstride evaluated at settlement.
Eonpour refreshes the mark while preserving its accumulated damage until settlement.
Battle End does not settle an unfinished window. Dragonquench stage four has
three damage contacts: two smaller hits followed by the finisher.
Nightwick - Tipsylay and Nightwick - Primepick carry the same native
Inebriate-enhanced hit filter (calcpoints 2090210801 and 2090211001, tag 1121).
They therefore receive the enhanced critical-damage talent and Tiltrim bonus
and contribute to Drunkslay; neither is an ordinary unenhanced Special hit.

Mistwing's cumulative authored tiers represent replacements explicitly. T4's
six points of all-type penetration replace T1's three physical points. T6 adds
another six all-type points during Inebriate. Its HP scaling is one point per
10% missing HP, capped at four, plus the same scaling again during a martial-art
enhancement. Both parts affect all penetration channels from T4 onward. Before
T6, the HP interval is 20%; no HP-scaling bonus applies before the first interval.
Source: Normal buffs 10270350/10270351 and passives 102703501–102703510 in the
confirmed export. The shared Mistwing correction also affects Wind builds.

Quick drinking's Falcon projectile is requested at the raw action's 0.3s
timeline marker. Three contacts land at 0.550s, 0.683s, and 0.816s from the
drink start, each with 0.487872 Physical and Attribute coefficients and zero flat bonus.

At 40 ms, ordinary Draught uses 15 Dragonquench casts in each Deepdaze window. Dodge uses 15, 14, 14 and 15. Global skill 20503106 permits Hero's Blood – Inebriate once per Deepdaze entry even though its cooldown is zero. Both presets open at full HP, which prevents pre-fight medicine use. See [Draught timing and numerical review](draught-rotation-cancel-review.md) for the opener, dodge sequence and remaining margins.

Reveldrift's second hit at 0.401941710 s does not permit a same-priority Deepdaze Special. Both openers use Deflect after that hit.

Both presets start at 8 m. Peakfall travels about 0.66 m before the strict
6 m decision at 0.2 s. The far branch advances another 3.3 m and finishes
the uncorrected tail at 3.09 m separation. Peakfall misses and the first
Hero's Blood overlap at about 0.468 s starts the clock. Jadeflush uses the sampled root motion until
0.45 s, then corrects toward the target. Its first strike therefore uses
the uncorrected displacement even when the second strike tracks.
Fixed Qi events reproduce the BT19 Fully Relayed Min and Min Dodge runs,
including the thresholds after recovery. The first breaks occur at 23.585 s and 25.179 s respectively. Ordinary reaches 29.99% again at 55.123 s. Dodge exhausts the dummy again at 58.169 s.
Draught is available in the standard path selector.

The four Fully Relayed builds derive from Dust's corresponding Min/Max gear at
tiers 96 and 100, with Gauntlet and Dual Blades weapon arts, Tiltrim, Deepdaze
armor attunements, and T6 Eonpour / Morale Chant / Skyspeak. The ordinary Min builds use T6 Envigorated Warrior, the ordinary Max builds use T6 Mistwing, and the Dodge variants use T6 Breaking Point. Both gear groups list Min, Max, Min Dodge, then Max Dodge.
The path defaults to Fully Relayed Min and Dummy 1 Min. Weapon and accessory Physical Penetration
attunements remain unchanged.

The Draught gear presets target at least 99% effective Precision after enemy Judgement Resistance. The ordinary fully relayed builds target 79–80% effective Critical Rate. The Dodge Min and Max builds target approximately 76.24% because direct critical chance also contributes to the critical outcome after affinity. Dodge gear tuning replaces whole Critical rolls and preserves the existing Agility, Power, and physical attack rolls. At BT18 this yields 74.44% and 76.91% effective crit on fully relayed Min and Max, and 77.26% and 76.71% on full Min and Max. Each affix uses its tier maximum, multiplied by 94% on relayed gear. Tier 96 is tuned at BT17 and tier 100 at BT18. BT19 shares tier 100 and grants additional crit through level stats and talents.

### CN 2026-12-11 preview

The December 11 notes are supplemented by CN grey records from exports f735bd6d and fd0ac380. Normal and Global records remain separate. The simulator uses its Boss category for multiplayer boss conditions.

- Grey dummy passive 1095921 grants Training Recovery (1002534) on the first qualifying hit. Incoming hits restore Vitality until activation. While active, incoming recovery stops, successful Deflect grants 3 extra (6 total, 7 with Fury Harvest T4), and the first +1 Vitality tick comes one second later. Ticks repeat every second. The first hit at least ten seconds after the grant restarts the timer. A refresh replaces a pending callback but keeps a tick that already ran. Normal damage includes recorded replays for activation. Outgoing recovery keeps its own two-second cooldown and excludes replays. Whether periodic hits and replays emit the native outgoing recovery event remains unverified. Bitter Seasons rolls 10% outgoing until T4, then 15%. Incoming hits roll 30% starting at T3. At five stacks T6 reduces Physical and attribute resistances by 6.
- Wolfchaser's Art T4 refunds an additional 20 Endurance on an Exhausted Sweep All burst, refreshes Empowered River Flow and applies Soul-Shaken. Sword Morph T6 grants Energy Surge and 20 Endurance on Martial Art damage against Exhausted targets with an independent 12-second cooldown. Energy Surge (10210417) holds two charges under one refreshed five-second expiry. Instant release 20201116 spends one charge.
- Rainhush Verdict's ordinary four hits split 2.16804 with 600 Physical and 327 attribute flat damage. The preview uses the grey contact windows below. Spring Might grants 3% shared channel damage, another 5% for the caster's Hush and Calm series and 6% more at Fuliang T3. Frostgleam grants 8% Affinity damage to Varied Combos.
- Spring Sorrow T6 refunds 25 Blossoms and five seconds on a hit against a boss or Combo target. Under 30% boss Qi it restores a charge every 30 seconds. Unfading Flower's Exhausted refund is five per projectile. Star Reacher retains its target gate and low-HP leech.
- Rustling grants 1.5% all attack or 3% paired. After Radiant expires it grants 4% until replaced. Zephyr Whispers T6 adds 6%. Under either buff the drum talent grants 60% Drum Series base damage, rising to 100% on Jadebreaker and Toneflux. Harmony Song adds 10% to those two. Dawnsun converts Rustling to Radiant.
- Vendetta inherits 15 seconds at T0 and a 20-second token at T1. T4 extends the token, summons and Rodent Hunt to 30 seconds. Bone Corrosion lasts 30 seconds. Riptide Reflex T1 grants five seconds of Bone Grinding (+20% Martial Art HP damage) and reduces the current Martial Art cooldown by two seconds on eligible Control hits. The interval drops from ten to five seconds at T4. T6 includes Light and Rodent damage and extends by one second per Light hit up to twelve seconds. Coiled Dragon has no simulated skill. At five stacks, Breaking Point T6 extends Disintegration on `LightAttackTriggeredEffect` hits even during Exhausted (CN `jm_tag` 1114, Grey 1161). Rodent (2070000102–2070000107), Light Attack Falcon (2090112001) and Falcon’s Pursuit (2090200603) qualify. The extension triggers once per second, capped at 15 seconds remaining. Only the Perfect Dodge route (10245332) counts ten extension attempts, resetting on the next qualifying dodge. The ordinary route (10245331) has no counter. Both grant 3 Physical and 3 Bamboocut Penetration plus 3% Critical Damage per stack.
- Grey shoujia layer 1 routes Wicked Defiance’s first collision (2090120101) through timeline 117 to graph 26. It restores 20 units of resource 105 (0.2 Heaven’s Will) on contact and primes one Vile Condemned hit for 10% within 20 seconds. Soaring High uses Physical and Bamboocut channels. Phantom Rally retains overlapping Chime stacks. Soulbreak grants the caster 10%. Starweave survives incoming hits. Art of Resistance grants 15% while shielded at T6 and 15% after breaking. Wildstride applies 25% to recording and Qi. Eonpour T6 retains T3’s 20% PvE base damage bonus during ordinary Inebriate. Deepdaze raises it to 35% (grey passive 27015 and rank 70106).

#### Rainhush Verdict contact timing

CN snapshot 34ee586c, Patch97.mpk at offset 230643823, `demo_char__grey.graph` node 254668 binds PlaybackSpeed to `skill_anim_speed` through input 328634. Type 842 cues change playback within the clip (LT222 record 264, `anim_base.lua` lines 2995–3004). Integrate each interval of normalized animation time multiplied by 4.967 seconds and divided by its active rate. CameraCtrl's 0.9 affects the camera. The ordinary Normal rates 0.6, 1.25, 1.1 and 1.4 reproduce the Normal C4 opening of 1.115388 s. Grey instead uses 0.6, 1.45, 1.3, 1.65 and 1.4 at fractions 0, 0.033427, 0.100685, 0.174386 and 0.291986.

| Route    | C1 (s)            | C2 (s)            | C3 (s)            | C4 (s)            | C5 (s)            |
| -------- | ----------------- | ----------------- | ----------------- | ----------------- | ----------------- |
| Ordinary | 0.306381–0.382949 | 0.434684–0.511729 | 0.660991–0.737930 | 0.991172–1.112409 | —                 |
| Lethal   | 0.309804–0.395206 | 0.452911–0.538313 | 0.693986–0.777337 | 1.070965–1.189559 | 1.356028–1.498922 |

These are eligibility windows at default speed. Sweep the sampled weapon and root spheres against the target and move dependent actions to first overlap. Retime the male root channel on the same clock, interpolating at movement decisions. Ordinary timeline 347 switches targeting at 0.893 s (graph 21) and opens MOVEPOST at 1.15 s (graph 16), after C4 closes. Graph 12 registers calcpoints 2020420101–04.

Lethal uses the same cues in both game layers. The preview corrects the inherited camera-based timings. Node 328704 uses rates 0.6, 1.3, 1.2 and 1.4 at fractions 0, 0.033427, 0.120822 and 0.174386. At fraction 0.275070, `@action_end` starts the second clip (254749, 3.967 s at 1.4×). As for other Bolt transitions, playback begins with the 0.2 s blend. Native collision delivery during the blend is unconfirmed. Timeline 349 retargets at 1.0 and 1.3 s and opens MOVEPOST at 1.7 s.

#### Rainhush Verdict in Guild War

Exclude buff `240000113` and its bonus attacks from ordinary PvE and training rotations. CN `imp_baiye.lua` (806, 1268, 1309) gates the ultimate skill slot on Guild War space `35006`. The `skill_map_id` values 34, 103 and 40015 identify controls (`wuxue_misc.lua` 114).

Solo and multiplayer PvE training use spaces `24029` and `240291` in both layers of `training_hall_const_data`. The 先琢 toggle passes `is_grey` to the same training launch path (`muzhuang_pve_setting_side_page.lua` 469, 615 and `imp_training_hall.lua` 408–440). Both buff layers set the third owner destruction flag to zero, which schedules removal on space exit (`buff_funcs.lua` 19).

`club_skill_level_data` rows 42301–42305 link effects 8805–8809 to skills 20204700300–20204700304. Shared actionline 20204700300 can grant the caster `240000113`. The paired spear route 20205700300 also grants it through graph 13, after looking up the Guild War skill for 20204 in graph 2.

Rainhush checks that buff, the saved targets of each collision and hit immunity before selecting the single-target bonus damage branch (grey graphs 47–55, calcpoints 2020420111–2020420114 and 2020420211–2020420215). A lone armored boss or dummy cannot enable the branch by itself.

#### Deferred CN details

The grey preview uses secondary rows where present. Independent cooldown tables support this precedence, though the Windows native reader and simultaneous dummy tick/refresh ordering remain unverified. No post-spend lockout was found. Rotation steps do not record press/release timestamps or swap priority settings. The 200 ms movement cache excludes Jade and Splendor charges. Ordinary skill caching does not establish a fixed delay. The simulator lacks individual party recipients for Soulshade's two Vitality per ally (20 per cast maximum) and separate trial-mode rules for Radiant.

### Snowbreak Spring and Deflect

Global HD/v2 snapshot `27bf9ab8`, action 20801206, selects the enhanced
soldier when Frost-Clad Night T4 and Inner Passion are present at cast start
(graph 11). The C1 collision (graph 1, node 27) requires T1 and Iron Guard
at contact for either variant. A miss cannot start the assist. Graphs 8 and
18 schedule the soldier 14 ms after contact. Its four attacks follow another
0.16, 0.40, 0.46 and 0.70 s later, independently of player recovery.

The calculator rounds the exported 0.5650857571428571 s marker to the
existing 0.565 s player hit. Deflect at that point retains the hit and
cancels the pending soldier. With immediate contact, the 0.580 and 0.600 s
options both allow scheduling at 0.579 s. Later sweep contact moves both
the eligibility check and the scheduling deadline. Actual collision and
same-frame event order remain uncertain in play. General's Bane Stab
(20801104) schedules at its C2 callback without the extra 14 ms.

### Strength mixed preset fillers

The one-minute Mixed presets disable target auto attacks and use no Perfect Dodge or successful Deflect. Finite Mixed uses sixteen Burning Heart charges, including a slower fifth charge before the first Heng Tab. After the first Snowbreak Spring, slide with Heng Q, drink and cancel with Deflect. Fit a Burning Heart between the third Mo Q and Dragon’s Breath. The third Fleeting Trace precedes the last Heng Q, so that slide lands during Inner Passion. The final Snowbreak Spring lands at 59.664 s. Mixed IV uses fifteen fast charges. Snowbreak Spring (VC) is enabled by
Snowparting Conversion (Tab), Grave Frost (LC), or a successful Deflect with
Frost-Clad Night. Tab and Grave Frost require T3 in Current. The CN 2026-12-11 preview unlocks both at T1 and moves the Iron Guard soldier follow-ups for Stab and Snowbreak Spring to T0. Steadfast Devotion T1 adds 10% base damage to all Anxi Soldier hits in PvE. Cleftpeak lasts eight seconds and adds 1.2% HP damage per stack, plus 10% for eligible hits at five stacks. The native readiness buff
lasts three seconds from application. Intervening Fleeting Trace or General's
Bane: Stab can fit within the window.
Do not restrict rotation searches to immediately adjacent Tab/VC or LC/VC pairs.
Tab must immediately follow a Mo Blade ability.

Pure Mhysa waits 0.7s before the second round's Conversion so waiting for
Fleeting Trace to recover does not consume the VC window.

Mixed Mhysa reserves the first Heng Q for combat. Its wait after Deflect is
50 ms shorter because Deflect runs on Mo before switching to Heng.

For CN, follow the [Strength build exception](rotation-search-constraints.md#cn). The calibration settings below apply to Global.

Calibrate the one-minute Strength presets at BT19, 40 ms ping, Simmering
Fish Slices, default global debuffs, Fire-Poison and Wraithstrike.
Use Mixed Fully Relayed Min for both Mixed routes. Enable dummy auto attacks only
for the two Dodge routes. Disable them for EW and both Mixed routes. Pure Dummy 1 Min uses Pure Fully Relayed Min EW.
Pure Dummy 1 Min Dodge and Pure Dummy 1 Min Dodge IV use Pure Fully Relayed Min
with Breaking Point. The Dodge presets retain their original IDs. The finite
EW preset uses `pure-dummy-1-min-ew` and its own Qi schedule because the build
changes exhaustion timing and the fast Grave Frost window.
Attach each Qi crossing after the triggering hit where possible. Independent
timed crossings follow damage by 1 ms.
The five-minute Mhysa presets preserve their supplied one-break encounter
and interpolate the other thresholds as described in [system architecture](system-architecture.md).

Both Mixed openers start at 18 m and close to 2.8 m during Flute.
The battle timer starts on Fleeting Trace hit seven for Pure EW, hit nine for Dodge IV, hit six for finite Mixed, hit eight for Mixed IV and hit nine for finite Dodge. Earlier hits of the same cast
retain their normal contact checks.

All five presets cast Legion Summon between the two missed slides. Both Mixed routes cancel Drifting Lanterns with Deflect before the second slide. Pure Dodge IV drinks after the second slide. Mixed IV cancels Flute with Deflect and drinks before the next Deflect and Fleeting Trace. Follow Snowbreak Spring with two Bursting Nine volleys. Cast the third Dragon’s Breath at 21.315 s before the second Flute, Drifting Lanterns at 38.112 s and the third Flute at 47.211 s before the last Stab. The last slam lands at 59.783 s on the Mixed build. Pure EW starts at 21 m, finite Dodge at 21.9 m and Dodge IV at 24 m. Both finite Pure routes cast full Drifting Lanterns between Legion Summon and the second slide. Finite Dodge waits 1.2 s before the opening Heng Tab. Pure EW uses the first Stab between Grave Frost and the second Snowbreak Spring. Finite Dodge uses Stab before the first Grave Frost to apply Fearful Blade earlier.

Use 0.58 s for early Snowbreak Spring cancels in these presets. All three Pure routes land 25 Snowbreak Springs. EW lands all 100 soldier attacks. The Dodge routes land 99, including three from the final cast.

Pure EW uses ordinary Deflect cancels and Heng Tab without incoming attacks. Drink at −2.861 s. Wait 0.6465 s before the first in-combat Heng Tab and 0.2465 s before the Tab that precedes the last Fleeting Trace. Dragon’s Breath starts at 13.484, 22.477 and 47.281 s. The last cast includes its own drink. Bursting Nine starts at 54.166 s and fires two seven-hit volleys. The final Snowbreak Spring lands at 59.201 s to fit the fourth soldier hit.

Finite Dodge lands both hits of each Stab. Cast Lanterns at −6.340 s and Deflect arrows one, three and four at 0.830, 3.930 and 5.414 s. After the second Snowbreak Spring, Deflect, use Heng Q and wait 0.65 s before drinking at 5.301 s. Deflect on Heng to unlock the next Snowbreak Spring. Dodge at 23.413, 35.409 and 47.425 s. Go straight from the second Mo Q through Deflect to Heng Tab so the next three Snowbreak Springs land during exhaustion. This preserves fast Grave Frost and fits a Drunken Poet strike at 34.499 s before Deflect and Dodge. Drink again at 39.575 s. Dragon’s Breath starts at 11.724 and 48.735 s.

On Dodge IV, switch to Mo for World to Sword before the third Snowbreak Spring. Land both hits of all three Stabs. Use Dragon’s Breath at 5.505 s. After Serene Breeze, Heng Tab and one Drunken Poet strike, hold Defense for 0.12 s to Dodge at 11.422 s. Activate Ghostly Step before the 23.5 s Dodge so its discount window covers the last Dodge. Drink at 28.524 s and hold Defense for 0.17 s before Heng Tab to catch the 29.5 s attack. Hold Defense for 0.04 s after the second Flute to fit both Stab hits before the 47.5 s Dodge. Wait 0.235 s before the final Mo Q.

Both Dodge routes use a third Mo Q and switch back to Heng before the 53.5 s Deflect. They spend one seven-hit Bursting Nine volley at 1 m after that Deflect. Switch to Mo for Serene Breeze and wait 35 ms before Heng Tab. The 25th Snowbreak Spring connects at 59.446 s on finite Dodge and 59.507 s on Dodge IV.

Pure EW closes the distance through the opening slides, Deflect and Heng Tab. Its first Snowbreak Spring starts at 4.55 m and connects at 2.13 m. Finite Dodge starts its first Snowbreak Spring at 5.45 m. Dodge IV moves to 8.35 m, starts Snowbreak Spring at 5.49 m and connects at 2.33 m including the dummy’s 0.5 m radius.
The old starts at 7.38 m and 10.4 m exceeded the 6 m approach band.
The animated hitbox approximates Global 20801206 graph 1 C1 from the
female clip 176668 right-hand cylinder projected onto the forward axis
at 565–600.716 ms. A miss prevents damage, soldier triggers, Dread
extension and the exhaustion cooldown reset. The ordinary Forgetfulness
grant uses a separate cast timer (graph 9).

### Export interpretation

Phalanxbane's `PhalanxbaneLight1` is the ordinary first light hit, numerical
20401001 / calcpoint2040100101 (ratio .2), not the full three-part baseline.
The November 9 normal export resolves skill Lv100 to .763704 Physical and
attribute coefficients, 211.2 Physical flat and 115.2 attribute flat. Its selected
shared action20401011 graph1/node156 route uses a .3-second startup followed by
the C1 marker at .29098120363636354 seconds and timeline457 graph83's ordinary
interrupt at .6363636363636362 seconds. Thus the cast-relative hit is
.5909812036363635 seconds and the boundary .9363636363636363 seconds, before
rotation ping. This is the exported provisional ordinary A1 route; held and later
combo alternatives are not merged into it. It uses the fixed modeled cast time;
rotation steps cannot customize its duration. Graph2's held-charge Endurance cost is not assigned to this first
light hit. A1 does not consume Inner Passion, summon Anxi soldiers or apply
Mountain Splitter; its damage uses the ordinary Light and equipped-Phalanxbane
pipeline and normal on-hit Vitality recovery.

Local references are under `local/datamine/`: `wwm-skills-normal-all.json`,
`wwm-skills-mystic-skills-all.json`, `wwm-skills-mechanism-all.json`,
`wwm-inner-way-normal.json`, and
`wwm-martial-arts-normal.json`. Prefer interpreted normal-variant fields;
ignore `versions` subtrees. Do not infer missing timing, route selection,
resource units, or mode-specific behavior from a damage baseline alone.

- Skill `byLevel` arrays use **level minus one**, including leading nulls.
  `aggregated` contains level-independent values. Implemented offensive
  Mystics use **level 81** (array index 80) from the November 26 Global export.
  Smolder, Dragon Head - Tide, and Ghostly Steps - Umbra use their established
  Enlightenment baselines from normal-variant `unassignedLevels` row 181.
  Row 176 reproduces the level-76 values for these routes. Ghostly Steps has
  identical damage values at levels 76 and 81. Preserve each authored hit
  multiplier when replacing coefficients and flat bonuses. Martial-art coefficients resolve from the normal
  curve's `SKILL_POWER_PRO_ATK` / `SKILL_POWER_PRO_HEAL`, with
  `SKILL_ADD_W_ATK` as `phyBonus` and `SKILL_ADD_WX_PRO_ATK` as `attrBonus`,
  read at **level 100** (array index 99) unless the value is `aggregated`.
  Derive physical coefficient, attribute coefficient,
  and flat physical bonus independently. Preserve source precision, retaining
  derived values to 12 decimal places rather than tooltip rounding.
- Runtime Inner Way and set-bonus `bySoloLevel` arrays use **the actual Solo Level**; slot 0
  is unused. Prepend that slot when importing source arrays. Null means no
  bonus, with no interpolation or talent-rank fallback. Resolve through
  the shared `effectForSoloLevel` resolver (through
  `innerWayDefinitionForSoloLevel` for Inner Ways) without mutating the catalog.
- Find a martial-art source rank by `talents.ranks[].unlockLevel`, not array
  position or world level. Its `talentIds` are a complete selection, not
  additions to prior ranks. Resolve them against `talents.definitions`.
  Runtime `talent[rank]` is likewise a complete independent array; missing or
  empty ranks contribute nothing. Solo Level and talent rank are separate.
- Rank-14 Additional Attack uses `effect.flatAttackBonus` to scale `phyBonus`
  and `attrBonus`, scoped by the martial-art skill tag. The normal Strategic
  Sword, Phalanxbane Blade, Mortal Rope Dart, Heavenwill, and Skystrike definitions also use
  `effect.coefficientBonusWithoutFlatAttack` when both flat terms are zero.
  Other arts do not inherit this coefficient exception.
- Preserve internal IDs used by saved data. Display names and translations do
  not change identifiers. Renaming persisted fields requires migration.

### Deliberate source exceptions

These are reasons to preserve existing data when refreshing from the datamine,
not a second catalog of current values:

- Smolder's tick factor remains **0.0532**, confirmed by observed damage;
  the exported **0.045** conflicts with that evidence. DOT flat bonuses remain
  inactive under the current damage formula.
- Dragon Head - Tide retains its confirmed enlightenment route. Its level-81
  pre-multiplier physical/attribute coefficient is **16.3610290566038** and
  physical bonus is **2709.92452830189**, followed by the existing upgrade/
  enlightenment factors. The source's level-71 row reproduces the previously
  confirmed 16.3591422641509 / 2483.50943396226 baseline; the regular curve
  is a different route and must not replace it.
  Its unconditional outcome-rate conversion prevents Abrasion on every combat path,
  independently of Deluge's Mystic Precision talent.
  After the hit, Dragon Head restores 80% of final damage as self HP through
  leech. Its missing-HP damage bonus uses HP before this recovery.
- Panacea's extra **Mystic Precision Enhancement** talent is intentional despite
  its absence from the rank-13 source list; see the talent audit.
- Echoes of Oblivion's Karma reduction is **10 flat Bamboocut Resistance** at
  every tier. The conflicting T6 wording does not turn it into a percentage
  or add a second reduction.
- Vendetta's stated duration increases mean **total durations**, not seconds
  added to the base. Rodent Hunt uses the confirmed **20-second** window despite
  text mentioning 15 seconds. Vendetta Mark means the same caster-specific Vendetta Token
  target debuff, not an additional status. Saved manual Buff events migrate to
  Debuff events, and saved Token overrides retain their values in the Debuff
  category with self-targeted Token actions and conditions retargeted.
- Mortal Rope Dart Tokens of Gratitude are intentionally ignored at the user's
  request. Rodent's Resilience uses the requested **1.5-second hold**, not the
  export's animation interrupt. Do not silently introduce token costs.
- Rodent uses the confirmed **nonmatching PvE route**; matching routes are PvP.
  The raw export-distance to editor-meter mapping is still unverified.
- Attr. Attack DMG Up is already represented by attribute channels and the
  primary-path multiplier. Its empty talent effect must not add that bonus again.
- Rising Momentum is buff `1055004`: a successful deflection adds 2% HP damage
  for `buff_maxtime` 5 seconds, capped at `buff_sameadd_max` 10 stacks. It is a
  general buff with no weapon lock, and its application is gated on a boss
  target through the `targetType` requirement rather than a skill condition.
- Yaksha Rush authors only the two base-animation hits, `230006101` at 0.2x and
  `230006102` at 0.8x. The base route also lists a simultaneous `230006105` at
  0.8x for its defense-break reward, which matches neither that reward's 0.5x
  skill text nor an unambiguous layer rule; the text value is left unimplemented
  rather than guessed. Its Vitality cost and cooldown come from the community
  wiki, not the export, which carries no resource-cost or cooldown fields. It
  uses a plain `cooldown` because it is currently the only Mystic carrying the
  Break Defense tag; add a `cooldownGroup` when a second one appears.
- Summon Lightning (`75120051`) applies Thunder Summoning at 0.403 seconds and
  permits an ordinary equal/lower-priority follow-up at 1.179 seconds; its animation
  ends at 1.591 seconds. The cast duration uses the follow-up boundary, not animation
  end. These values come from the export route rather than a measured schedule.
  No cooldown or resource cost is authored. Its
  30% is the source's independent DMG Bonus (`calc_cause_change` cause 50), so
  it belongs to the Mechanism damage category and not to DMG Bonus Category 1.
  The export's `buffremove_add_buff` grant of `1500232` is a client-side usage
  lock with no combat effect.

## Authoring rules

Use existing data mechanisms before extending the engine. Prefer explicit tags,
requirements, actions, and definition modifiers over skill-ID conditionals.
Percentages are decimal ratios unless a runtime parameter explicitly uses
percentage points. Keep IDs stable and references resolvable.

### Distance and contact

See [Attack contact audit](attack-contact.md) for the regional coverage, geometry sources, unresolved actions and preset comparisons.

Rotation distance starts at 1 m unless a Move specifies another position.
For animated hitboxes, a manual Move replaces player travel but the weapon still sweeps against the new position.
Manual Move events keep their original ordering and replace any travel in progress.
Every cast samples the current separation. Actions, including triggers and DOTs,
sample again at their own times. A stationary target and a straight line between
the two characters are assumed. The calculator does not load animation assets.

- Give each player action a path, verified walking window or `movement: null`
  for no modeled automatic travel. Null also covers unresolved Defense,
  neutral inputs for directional actions like Dodge and Ripple, and actions
  with negligible root drift. A composite uses its executed components.
  Triggered effects do not start separate player paths.
- `movement.path` lists pairs of local seconds and cumulative forward metres.
  A skill ID can reference another skill's sample list. Negative travel retreats.
  `stopAt` limits an approach without pushing a nearer player back. Otherwise
  crossing zero puts the target behind the caster until the next turn or cast.
  Each path in `movement.phases` starts a new approach facing the target. Its
  first sample sets the turn time in the original component's local seconds.
  The new origin is the absolute separation at that time. A cancel clips
  the active path and excludes later turns. With `preserveRecoil`, discard
  blocked forward increments so a subsequent retreat starts immediately.
  `onHitPath` replaces the remaining animation at its first sample only
  after contact, as on Bladebound Thread's boss branch.
- A phase with `at` changes position instantaneously. `offsetFromStart`
  is a signed forward displacement from the saved cast origin. An `effect`
  phase requires its marker at `selectAt` and teleports to that effect's saved
  distance, using `defaultDistance` for a newly summoned marker. A self
  application with `saveStartDistance` records the caster's original position
  on the replacement effect. A `walkFrom` phase permits directional input
  after forced movement, within the exported walking window.
- `movement.bands` selects the first matching inclusive `upTo` or exclusive
  `below` at component or phase start. A band's own `path` selects a different
  clip, as in Northwind Sweep. `to` scales the path to a signed final
  separation (negative for a pass through the target) and `travel` scales it to
  a displacement. Without either, use the original path. Cast timing modifiers
  affect the samples and an interrupt cuts the path at its interpolated position.
- `selectAt` samples the range before a later correction starts. The
  `correctUntil` sample marks the end of scaling, followed by raw travel.
  A lateral destination (`side`) can slide along the two-body collision
  boundary. For a crossing with `lateral` displacement at selection, the
  third path coordinate gives side motion. Rotate and scale the dash to
  the selected offset, then measure signed separation from the target.
- A fixed `hitbox` is an inclusive pair of signed forward distances.
  `strictHitbox` excludes exact tangency, as on Fleeting Trace. Its first
  five cylinders extend to 8 m and its last four to 9 m before padding.
  The target overlaps when its signed center lies between the lower bound
  minus `hitboxRadius` and the upper bound plus `hitboxRadius`. The radius
  comes from `data/boss.json` and defaults to zero. Both training presets
  use model 37384 in the Global `wwm-target-models.zip`, whose Scene Root
  cylinder has a 0.5 m radius. The two legacy dummy profiles use the same
  radius. Leaping Toad's first hit therefore reaches a dummy centered at
  about 1.784 m at release, including opener travel. An action with
  `targetCenterOnly: true` instead tests the signed
  center against the unexpanded bounds, including for a swept check.
  Walking goals, movement bands and damage bonuses use center distance.
  Give on-contact applications and triggers the same bounds and `requiresHit`.
  Keep independent costs and cast grants separate. With `sweep`, use the
  first overlap in the skill's `window` or its selected band's window. The
  opening hit, its dependent actions and a cancel on that hit move together.
  Missing the whole window leaves the action slots in place and grants no hit.
  `lateContact` supplies a second window and bounds when another collider
  can register the same hit later in the swing. Hero's Blood uses this
  for its late spheres. An animated opening with `sweep` also moves a
  hit cancel, including a standalone route, and can use a band-specific
  `hitbox` alongside that band's path. `missHitbox` on a continuation
  replaces its usual contact when the opening sweep misses. `hitboxAt` samples separation once for an attack
  fixed in the world while the player continues to move.
- When a separate interrupt marker has `sweep: true`, the hit cancel waits for both the marker and the opening contact. Sweep All uses this to preserve its 0.304 s minimum. A trigger scheduled at the end of a hit cancel follows that endpoint even when it has no hit requirement. Give simultaneous strikes separate bounds on their grants when they can land independently.
- An animated hitbox with `sampledIntervals` uses rows of
  `[seconds, low1, high1, low2, high2, ...]`. Test each interval separately
  at that instant and take the first overlap. Global Lite fa420855 Drum
  Heavy 1 (107150, ribbons 877/872) uses the female track at 1.2×.
  The aligned 18-sphere reconstruction subtracts root travel and the
  0.5 m reference dummy padding before runtime movement and radius apply.
  The first 46 samples are about 1 ms apart, then about 5 ms. Other
  target shapes are approximate. The male track peaks at 8.50 m versus
  8.84 m for female. Heavy 2 assumes caster-relative cylinders 266825/6.
- Serene Breeze uses a 2.5 m sphere (Drum collider 230247). Crane's Cry
  freezes selection at 0.507619 s and dispatches at 0.567619 s. Against
  one stationary level target the near branch below 8 m and the 3.6 m
  sphere centered 6 m forward cover through 9.6 m before padding.
  `markedRange` extends selection for an active target effect at sample
  time (caster-owned Tangled Gauze 200211 within 16 m).
- An action with `targetSamples` collects all successful range and
  requirement checks at the listed seconds from cast start. Keep a separate
  selection per action and settle once at its damage or trigger time.
  Direct Onslaught selects for its delayed attack strictly inside 20 m
  at 0.50375 s, independently of first contact, then triggers at 1.10375 s.
  Inner Balance Strike III instead samples the caster at each marker and
  includes the exact center bounds of 4.5, 5.5, 6.5 and 10 m.
- A moving attachment uses `hitbox: [[seconds, low, high], ...]` in the
  same signed coordinates. The first and last samples bound the active
  interval. Interpolate the two edges and actor displacement between their
  respective keyframes. Restart the test at a teleport or change of facing.
  Damage or a trigger requires overlap by the cast cutoff and fires at the
  later of first overlap and the authored marker. With `sweep: "overlap"`
  the authored time only identifies the saved interrupt. Follow the first
  overlap even if earlier. Exact tangency alone gives no physical overlap.
  Put the samples on one
  action. Its `requiresHit` siblings at that marker share the result and
  need no duplicate hitbox. For a delayed grant, `hitDelay` is the difference
  between its marker and the parent's, also applied after a late contact.
- Walking follows the game action behind `interruptPriority.sourceSkillId`.
  For a timed part of a charge, identify its `sourcePhase` as `startup`,
  `hold` or `release`. Only these parts can inherit a parent's source ID.
  Ordinary casts use their own ID and the `cast` phase. The simulator checks
  the selected component after resolving requirements, interrupts and ping.
  A positive-duration window permits the selector even if the player chooses
  Stand Still. A manual Delay also permits walking. Action-specific
  `steadyState.unitsPerSecond` takes priority over `combatMoveSpeed`
  in `data/system.json`. The latter provides the weapon-family fallback,
  using the parent's weapon if necessary, and a default for manual Delays.
- A skill or Delay step can request `moveTo` metres of separation. A skill's
  `moveAfter` is the earliest allowed start relative to the cast. Only time
  within eligible components counts. An omitted goal continues an unfinished
  walk across consecutive eligible steps. A stationary cast, forced travel,
  manual Move or explicit `moveTo: null` (Stand Still) stops it. Saved goals on
  ineligible steps are ignored. Stand Still preserves automatic skill motion.

The December Global WDM audits sample animated attachments against the
stationary upright model 37384 segment from ground to 2.4 m. The moving
bounds use the female binding, except where specified. Convert the dummy
interval to local edges by removing 0.5 m from both ends so the simulator
adds the selected radius once. Reduced piecewise linear tracks approximate
the exported poses. Applying them to a different body size, moving target,
vertical offset or turn remains approximate.

WDM snapshot a88da978 supplies the following attachment tracks and limits.

- Snowparting Conversion clip 176574 sweeps from about 0.498 to 0.548 s.
  Choose the Conversion branch at 0.35 s and stop scaling at 0.49 s.
  General's Bane graph 111 uses the forward-input routes on level ground.
  Track strictly below 10 m with a 0.75 m forward and 0.5 m side offset.
  Below 2.5 m, Q and Q2 step back before advancing (176150 and 176186).
  The longer slides use 176168 and 176204, opening at 0.53854 and
  0.61342 s. Slash and Stab use both contacts from 176222 and 176240.
  Sub-millisecond differences on the short slides, Conversion and
  finishers are aligned to the authored markers. Stab grants its target
  effects and soldier trigger on the second contact.
- Bladebound Thread 174334 has one opening hit. Take the earlier contact
  of the moving sphere and the 0.41934–0.46686 s cylinder, no earlier than
  the 0.4003 s melee marker. At 6 m the cylinder wins, at 8 m the sphere
  reaches the dummy around 0.469 s. On a full cast a hit selects the boss
  chain on the dummy. On a miss the retract clip 174342 begins at 0.49333 s.
  Its moving cylinder can still reach about 13.78 m from the starting
  position. The shorter root cylinder adds no earlier contacts for those
  misses. The final retract sphere is too short to recover the miss.
- Plumage Sweep launches four independent ribbons at 13/24 s. At 16 m
  or farther on release, aim at the fallback point instead of the dummy.
  A 17 m cast can still connect. Tangled Gauze follows the first contact.
  Sky Grasped launches its uncorrected Falcon at 0.666 s. Its reward follows
  the projectile hit independently of the initial strike.
  `projectile.path` stores launch-relative ticks, side, height and forward
  coordinates. For aimed shots the final pair gives side and forward at
  `aimLimit`. Interpolate by launch distance and use `ticksPerSecond` for
  the animation clock. Check the upright target axis and summed radii.
  The Falcon also sweeps between samples. These are geometric timings for
  a ready projectile. Loading, render frames and server settlement can vary.
- For grounded Jump Heavy, count 0.2 s before heavy activation to cover
  both rig thresholds (0.1824 and 0.1932 s). Shift Fan motion and hitbox
  samples accordingly. Close contact starts at 0.85916 s. Grounded Deflect
  returns after landing (estimated 0.914–0.923 s) and a slot callback.
  Allow one estimated 60 Hz frame, rounded to 0.94 s from jump. Native
  ordering is unconfirmed. An explicit false interrupt flag suppresses the
  airborne contact cancel. Migrate the old 1.025 s key to grounded recovery.

The Sword Trial scene enables collision between the active player and boss
controllers. Their 0.5 m radii give 1 m support on level ground. Use
`stopAt` on blocked approaches such as Dragonquench IV and Soul Sweep.
Respect explicit crossings such as both Hero's Blood finishes. Combat
magnet membership and the damage capsule are separate from this check.
The static Android comparison supports these controller and contact rules.
Exact Windows frame timing and server parity remain unverified.

Leaping Toad uses clips 59581 and 59554. The first sphere opens at 0.659846 s.
The second
sweeps from 1.133 to 1.466 s. On overlap, `movement.onContact` replaces
the remaining lunge with the signed impact and recoil of clip 24801 from
its 400 ms start at 0.6 forward scale. This approximates an immediate
transition and ignores the 100 ms blend. A 1.15 s preset cancel still ends
at 1.15 s. At 2.5 m only the lunge connects. At 4.084 m the cancel precedes
contact and grants neither Toad Venom nor Turnaround. A longer cast may
land after the nominal second hit marker.

Soaring Spin (2300058) checks dash tracking at 0.72 s. The calculator uses
the level 41+ route (timeline 192, graph 4, `DistanceBranch` 117). Tracking
requires a distance strictly below 12 m at levels 31+ or 10 m at levels
1–30. The game requests the player's position and the target's lock point
at that time, falling back to the target's position. The dummy's 0.5 m hitbox
radius affects contact only.

With aligned facing the male track at selection has retreated 2.676078 m
and moved sideways 0.200121 m. The strict starting limit is 9.322254 m
at unit scale. The female track gives 9.469363 m. Use the male track for
the calculator. Scale only clip 24956's dash between 849 and 1049 source ms
toward the far-side 2.5 m offset with 0.1 m lateral offset. The subsequent
raw movement leaves about 2.69 m at the one-hit cancel and about 1.52 m at
the second hit from melee. The first attachment sweeps during 0.795-0.983 s.
The second uses its signed interval behind the actor at 2.025 s.

Regenerate `data/skill-walking.json` with
`node script/import-skill-walking.mjs <path-to-wwm-skill-walking-v1.json>`
and `npm run format`. The WDM export links Global skill IDs to actions.
The import keeps unambiguous routes with positive translation evidence or
gameplay observations. A direction write alone can turn the character.
The simulator requires evidence of actual translation and rejects locked
denials, unmapped phases and components with their own forced path.
Use Medicine grants run input at entry. Flute has an input-driven movement
controller. Scarlet Spin and Ribbon Heavy do not permit directed walking.

For a sustained direction, the export distinguishes movement applied to the
character from animation played in place. The rates below are predictions
from the game data. They assume full input, one world unit per metre and no
acceleration or blending.

- Piercing Dart (20702101) uses the same movement layer during startup and
  hold. The four directional clips apply 2.275 m of root travel over 1 s.
  Both phases therefore share the calculator's 1.5 s charge window. Release
  is separate and has no walking evidence.
- Cyclone Waltz (20603102) enables movement from 0.7 to 3.3 local seconds
  on timeline 67. Clip 440996 runs at 1.6× until the walking selector
  at about 1.554 s. The movement controller requests 6 units/s with
  `MaxSpeed` set to 1. The model assumes the cap applies to horizontal
  travel. A full window covers 1.746 m at 1 m/s. The engine's enforcement
  of this cap remains unverified. A 2.816 s cancel leaves 1.262 s to walk.
  A full channel plays exit clip 379700 from 3.3 to 3.95 s.
- Flute (2300075) commands 5 m/s on both movement branches. The export
  shows no generic speed override. A 0.8 s cancel permits up to 4 m.
  The final effect of controller blending remains unmeasured.

`wwm-avatar-speeds.json` gives 4.75 m/s for ordinary combat movement.
The three modao entries (15, 28, 44) in `804-weapon_data.json` map to
`weapon_106`. Both `fight_skill` and `fight_run` are 4.2 m/s.
`fast_run` is 6.6 m/s.
Burning Heart (20402002) selects a separate run loop during normal and
enhanced Charge 2 or 3. The loop moves the character 3.397067 m in
0.866 s at unit playback, giving 3.92271 m/s. The 0.4s pre-charge,
ping and release contribute no walking. A fast third-stage hold permits
4.053467 m of travel over 1.0333s, reaching 6.553467 m from 2.5 m.
The release has separate controller motion, sampled from `skill_20402101_3`
at 1.2×, with a 2.5 m destination in its tracking band. The middle branch starts at 2 m and excludes 8 m.
Mixed presets aim for 7.99 m. A shorter hold can release closer. The
tracked slam reaches 2.5 m by 0.70833 s. Clip 247506's male weapon
cylinder is active at 0.64262-0.72597 s and its sphere at 0.80015-0.84099 s.
At 7.99 m contact begins around 0.7173 s and 0.8001 s. At 8 m only
the sphere connects. Only this second hit can grant Charge Enhancement
when the target is already Exhausted. Keep the first action slot as the
historical cancel marker so saved hit attachments do not change indices.

Movement speed alone does not establish permission to walk during a cast.
Legion Summon stops any previous walk. The player
reports a stationary cast, action 20402102 has no `SetSkillMoveable` node
in either Global variant, and its animation 20402103 has no root travel.
The 1.167s MOVEPOST marker is an interrupt gate. The player confirmed that
Flute of the Tides allows walking. Both Mixed dummy presets open at 18 m. After two General's Bane slides, they walk from 4.41 m to 2.8 m during the first Flute. Both cancel with Deflect.
Mixed Mhysa starts at 5 m and reaches 1.5 m during its 0.8s Flute.
The v4 cast movement export denies walking by default for both variants
of action 23727001. Deflect and Successful Deflect stop inherited walking
and have no walking selector. A saved walking goal on either has no effect.

Fleeting Trace (20801105) applies animation motion to the player. The
locked-target model samples the female Hengdao `skill_cyz_01` root track
from 0.2143s into the cast, aligned to the nine contact times. It retreats
about 0.82 m, surges up to 2.21 m ahead of the starting point, then ends
about 0.25 m behind it. The unlocked direction flag does not establish
free walking while locked on. Snowparting Conversion (20801110) starts its
approach at 0.35s and closes from 1.5–6 m to 1.5 m. This puts Leaping
Toad in range even when the preceding Deflect stays stationary.

Outside the dummy openers, Mixed Strength uses 1.5 m for voluntary melee approaches. This matches the
target offset in Snowparting's standard light attack and Snowbreak Spring
approach branches (Global Hengdao actions 20801001 and 20801206). A skill
can still move closer.

### Timing and state

1. Modifiers snapshot when the owning skill/component starts. Use them for
   timing and cast-wide state, not bonuses that must inspect each hit.
2. Actions resolve chronologically. An action snapshots state before its own
   changes, so on-hit applications affect later hits, not the triggering hit.
3. Buff/debuff effects and ordinary requirements inspect action-time state.
   A requirement `{ "resolveAt": "skillStart", "operand": [...] }` instead
   freezes its result at the owning component's start. Individual self/target
   effect conditions in an action requirement array may also use
   `resolveAt: "skillStart"`; those read the owning row’s starting buff/debuff
   state while unmarked conditions still inspect action-time state.

Normal action `time` is seconds from cast start. Keep action arrays in
nondecreasing time order; array order resolves ties. Actions may occur after
cast completion. Effect actions may use `time: "expire"`. Refresh invalidates
the prior schedule. Extending an effect moves its expiry actions to the
new end without repeating application actions. Consuming it cancels the
pending expiry. For example, extended Radiant Drum grants Tailwind once
at its new end, and extended 上青霄 defers the Dragon Might refund.

Cast time excludes ping. `ignorePing: true` suppresses latency for that skill.
All Mystic skills, including their composite components, ignore ping. Defense, Dodge, Perfect Dodge, Deflect and Successful Deflect each charge input ping once. Successful Deflect can absorb that latency into the wait before an incoming attack.

#### Drifting Lanterns

The initial cast uses ordinary recovery at 1.737391 s as Full Cast.
The animation continues to 2.465217 s. At 1.217391 s the priority drops
from 99 to 2, allowing higher-priority follow-ups. At 1.234783 s MOVEPOST also admits equal and lower priorities, including
Fleeting Trace. Detonate reaches MOVEPOST at 1.45 s including startup.
Global 27bf9ab8 initial timeline 979 starts graph 37 at 0.486957 s.
Its unbound delays 433 and 435 preserve the automatic sequence and Archery
through both cuts. Turnaround remains a full recovery effect.

Global manifest `27bf9ab8`, skill 2300200, normal level 81 (index 80) gives
5.9417358 physical and attribute scaling and 980.386407 flat physical damage.
The T6 PvE route uses calcpoints 230020007/8/9 at 40%, 28% and 40% of that
baseline respectively. Both tier bonuses are already included. T4 reduces
the initial cooldown to 30 seconds. Global normal and Grey
`skill_resource[2300200001]` require and spend 50 Vitality (resource 16)
at segment 0. Detonation and automatic arrows have no additional cost.

The five Sky Lanterns stacks track uncommitted shots. Each automatic check
consumes one and schedules an independent attack after 0.4 s for the first
shot or 0.8 s for later shots. Recast 2300201 requires Lantern Archery
from 3.486957 to 12.386957 s. It reserves the remaining stacks immediately.
The eligibility check decides ownership even during the short gap before
the client writes the lantern state. A successful dodge 0.05–0.35 s into
the backstep adds one arrow and grants 15% damage reduction for 2 s.
The movement path uses the Global male clip samples. See the two
`driftingLanterns` routes in `wwm-skill-timings.json`.

On triggered damage, `flight` adds travel to the authored offset. The
simulator samples player-to-target distance at commitment as a proxy for
projectile distance, subtracts the target radius, then advances speed
before displacement at 60 Hz. Manual blasts include the 0.954 s launch
and 0.1 s callback delay. On flight expiry only the manual blast detonates.
This single-target approximation omits steering, moving lantern positions, control
immunity and cleanup of surviving lanterns. It never adds a second explosion
after a successful detonation.

Automatic arrows also carry a `selfHit` from Global calcpoint 230020002.
Its physical and attribute coefficients and flat physical bonus are 2% of the
level 81 baseline, without the non-player doubling. The distance branch checks
3 m horizontally and ±3 m vertically. The simulator uses current distance to
the target at impact, includes 3 m, and assumes equal elevation. Only the
automatic contact schedules incoming damage. A committed arrow retains that
check after a recast. Manual blasts and the perfect-dodge arrow have none.

#### Rotation combo eligibility

`data/skill-combo.json` defines the follow-ups admitted by a source cast.
The source skill's optional `comboGrantRequirement` gates all of its grants before their individual requirements are checked. This lets previews change a tier unlock while sharing timing and cooldown rules.
Each group lists the skills that consume its readiness. A grant can restrict
the choice to a subset of those skills. `from`, `opens`, and `until` are
source-local timing markers adjusted by the cast's modifiers. When a buff grants
readiness before the input can connect, `from` marks the grant and `opens`
marks the later connection. `duration` is a fixed lifetime from the grant.
`from: "end"` uses the resolved completion of the ordered cast. A grant with
no authored close has an unknown deadline. A group can delay reuse after
consumption. A grant can clear that delay, grant multiple uses, or carry a
separate cooldown on reapplication. Ordinary successive attack groups
clear on the next input, with explicit preservation rules such as the three
seconds from an interrupted attack's end for Infernal Twinblades Dodge.
An individual grant can override its group's `consecutive` flag. Avalanche
requires Stonebreaker Cleave as the next ordered skill. Deflect or Defense
breaks that link. Mountain Shaker (buff 200169) grants two additional Cleaves
for eight seconds on a qualifying hit against an Exhausted target. Other
skills, including Flute of the Tide, leave those uses and their expiry intact.

For General's Bane, `from: "hit"` selects at the resolved damage action
(at the earliest 0.526s for Q and 0.611s for Q2 before modifiers). Slide contact before the
battle anchor automatically counts as a miss. Contact on the anchor is in
combat. A completed prepull, out-of-range or explicit miss uses `from: "miss"` at cast end
as a proxy for HitOver cue 129. Its live
arrival time is unknown. An interrupted miss supplies no callback. Q's miss grants Q2 (200141). A Q hit or
either Q2 outcome selects Stab (200143) with Inner Passion (200139), otherwise
Slash (200142). Thus Q → Q2 → Fleeting Trace → Stab works with both slides
in prep and no Force Miss. Q alone in prep leaves only Q2 available.
Only the player's slide can issue this one-use choice.
The Global General's Bane route audit and Sensor33 describe the initial choice.
In-game testing also confirms that applying Inner Passion upgrades a pending
Slash to Stab and losing Passion leaves Stab available. `upgradesOnBuff`
replaces the indicated choice in an open window on self-buff application.
Stab gets a full four seconds from the upgrade and keeps the remaining use.
Applying Passion again cannot refresh an existing Stab, upgrade a missed
first slide's Q2 or reopen a spent or expired finisher.

Grant conditions and cast requirements use the shared combat requirement
evaluator. Known delayed inputs are checked at the worker's resolved start
after cooldown, resource, attack alignment, and ping. The current editor
position uses the worker snapshot to offer skills, then the worker rechecks
the actual cast when the selected skill changes timing. The existing
interrupt rules independently determine whether the previous skill can be
ended at its selected timing.

The editor marks unavailable rows and disables unavailable choices. Existing
rows, their action indexes, and their damage and healing remain available for
inspection. Combo eligibility adds no combat events or damage modifiers.
Composites such as Scarlet Spin and the Sword Morph Vagrant Sword branch keep
their existing internal requirements. Only the modeled actions in the
calculator participate in editor checks.

#### Rotation interrupt timing

Selectable cast definitions store `interruptPriority` with the datamined
controller skill ID and its priority. The December 12 Global Normal audit
cross-checks `priorities` against the executing action's `priorityOverrides`
and raw skill definitions. Bolt retains the audited CN clocks except where
Global measurements are specified below. Use the controller
carrier where it differs from the owner of the damage, such as the grounded
Forsaken Fame input on 20301001. Synthetic shield rows have no
native incoming priority. They cannot qualify through a priority comparison.

A cast's `castTime` provides its default interrupt boundary. A route can specify
`defaultInterruptTime` separately when its selected duration differs. Full cast
ends at the later of the recovery boundary and the last in-cast event, after
timing modifiers. Mark intentionally delayed effects with `afterCast` so they
stay on their own schedule. Hits before the active recovery boundary need a
legal follow-up. At or after that boundary the next skill uses ordinary input
rules. The editor uses the worker's resolved boundary when the current combat
state changes it.
Timed hits, heals, effects, triggers and resource gains within the active cast
supply ordinary interrupt choices.
`interruptAtActionTimes` also exposes other positive action times when the source
confirms high-priority breaks through ordinary cast states.
Mark an existing action with `interrupt` metadata
to use its timestamp, or add an action of type `interrupt` to mark a time
with no combat effect. These markers have no action snapshot or combat-log
entry. A composite can use `interrupts` on a sub-action reference to mark
an existing event for that parent cast. The `action` index is local to the
referenced skill. In a sequence, `part` is the zero-based component index
and defaults to the first component. Primary and fallback components share
the referenced interrupt timestamp, as in Burning Heart's fast and normal
slam routes. Mutually exclusive references such as the Sweep All stances can
share an interrupt `key` at a common local time. The active stance uses
that cutoff and the selector shows it once. When a reference has a fallback
with different event times, the same selector choice ends on the matching
event in whichever component runs.
Explicit `interruptPoints` times are supported for older skill
overrides.
The editor pairs elapsed time from input, including ping and timing modifiers,
with a hit ordinal, a resource or throw count, or a startup or recovery phase.
The worker resolves these times for the active cast and its components, including
saved legacy routes. Choices show their description alone when the worker
cannot resolve their time from the current cast, such as on unreached rows or
before a different cast is selected.
A point can supply `description` when
counting direct actions would give the wrong label. A `skillShortName`
description uses the localized short name of its referenced component, such as
Drunken Poet's Drink. Drink completes at 0.626s without a follow-up and skips all strikes.
Instant Drink uses the zero-second route and requires an interrupt.
The `blockRepeatAfter` rule in `data/skill-combo.json` prevents restarting
Poet directly after strikes one through four. Select all five in one cast
or insert another skill, such as Deflect, before restarting. A delay alone
does not reset the chain. Drink alone and a completed fifth strike allow
another Poet subject to normal interrupt rules. The editor flags 3+2 as
invalid and the calculator retains the assigned 1–2–3 then 1–2.
The first four Poet strikes reach ordinary recovery at 0.580, 0.436, 0.550
and 0.600 seconds on their respective component clocks. On strike five
(2300150), the hit at 0.5382s occurs before ordinary recovery at 1.750s.
The saved fifth-hit shortcut selects this hit on the fifth component.
It requires a legal follow-up even when Intoxicated skips Drink. Full cast
retains recovery. Both choices apply the hit and Vitality refund at contact.
Global Normal and Grey 2300045 use priority 2, with codes 1/2/3 for higher
priority and code 3 for both equal/lower branches. Timeline 28 enters MOVEPRE
at 0.505s and POST at 0.626s. Deflect (7) can interrupt at startup. General's
Bane 20801101–4, Flute 2300075 and Avalanche 20401103 (all 2) cannot.
An invalid cut retains its authored selection for correction and resolves
the `recoverySkill` component alone, including its ordinary Turnaround timing. The cast-time column shows
the resolved duration after combat requirements, speed and input latency.
Use `atEnd` for cleanup that moves to the interrupt, `retain` for scheduled
effects that continue after it, and `omit` for actions removed at the boundary.
These arrays use the owning cast's action indexes.

An early interrupt can use a skill from the same equipped weapon, a Mystic
skill or a General skill. A Mystic or General cast uses the weapon active
when its cast starts. An attached weapon switch between that cast and its
follow-up does not change the required weapon.
Among eligible skills, higher priority grants default follow-up permission.
An authored `interruptPriority.windows` entry changes the outgoing cast's priority
from its inclusive `from` offset until the exclusive `until` offset or the
cast's ordinary recovery. These are unscaled action seconds. The incoming
skill and the outgoing cast each use the action selected by `whenBuffed` at their own cast start, falling back to base priority. Consuming a buff during release does not change that cast's priority. Explicit follow-up permissions
still apply during an override.

For a composite, `segment` limits the window to that zero-based component.
Burning Heart uses priority 2 during the slam only. The Normal action layers
set it at different points before or on release. Both agree on release-local
hits at 0.48175799 / 0.60844938s for stage one and 0.642618515 /
0.8001455641666667s for stage two. Stage three keeps 0.7158s as the first
interrupt key and computes the actual contacts from the weapon track. MOVEPOST opens at 1s.
Charge speed changes the hold duration. The December 11 Global Normal row
keeps priority 1 until the selected `e_hold_*` release sets 2. Its nominal
setup is 0.312s or 0.322s. Keep the measured 0.4s opening until the time from
input to the main charge is verified. Saved numeric cutoffs migrate to the
corresponding hit.

Second Track Slash uses charged carrier 20202006 at priority 1. The Crisscross
recast uses its own action 20202111 at priority 2. The four ordinary Virtuous
Enthroned inputs use 20901006 through 20901009 at priority 1. The hold events
on the first action apply to charged releases only.

Flamelash (20502003) enters at priority 2. SkillRelease writes 1000 and
the queued martial-art check then writes 8 for Common or Valor (205010
or 205011). Both map to `infernalTwinblades`. There is no timed interval
between writes. Windows use the first matching entry, so the martial-art
override precedes the release default. Other arts retain 1000.

Echoes of a Thousand Plants uses timeline 105's 1.093s POST gate. Timeline
106's priority 20 is outside this release. The Global collider activates at
0.5963992753846155s and the buff applies at 0.600s. The earlier cutoff keeps
damage only. The named cancel and saved 0.625s cutoff select buff application,
preserving healing and Dew. The automatic Fan QQ alias shares the buff delay
and deals no damage. These clocks exclude live input and contact delays.

Dragon Head – Tide runs at priority 999 after its 0.015s startup marker and
allows ordinary replacement from its 5.8s recovery. Deflect at its damage
hit is rejected. Fleeting Trace and Realmplay use priority 1000 from release.
Reveldrift uses priority 1000 from 0.466s and still admits Realmplay at 0.63s.
Hero's Blood – Inebriate uses priority 1000 from 0.7727272727272726s until
2.909090909090909s. Heavenfall Surge uses priority 1000 until 0.9s, then sets
priority 2 before its second hit. Its Global and CN action graphs agree.
For an earlier MOVEPOST on the modeled cast, `interruptPriority.movePost`
adds a selectable recovery point. Its `time` is in unscaled cast seconds.
Code 3 admits equal and lower priorities from this point through POST.
Use it where both combo and non-combo masks admit code 3. Keep explicit
weapon, guard, exclusive route and tag restrictions. Do not copy a parent
clock into a component. When ordinary recovery already uses MOVEPOST,
no additional point is needed. Use `retain` for independent pending events.
See the [MOVEPOST audit](movepost-audit.md).

A point can `allow` named skills at other priorities, or use `only` for an
exclusive route. These permissions also require weapon eligibility.
`denyTags` records an excluded follow-up class. A skill with
`requiresInterrupt` needs a previous point that explicitly admits it.
The 0.3125s Endless Cloud point admits Emerald Dewtouch at equal priority.
Reveldrift's 0.63s marker admits Realmplay, the second Q input, at equal
priority. The 0.40194171s point derives from Reveldrift's second hit.
Realmplay uses the Normal 20503102 recovery gate of 0.466s and applies
Strayhunt on its single hit at 0.160908678s. The level-100 damage terms use
hit 2050310201's 0.5 multiplier.
The December 6 export confirms the same Normal recovery gates for Dragon's
Breath and Smolder using their regular and alternate animations. Without
Intoxicated, the gate is 2.500s and Full cast waits for hit two at 2.72768958s.
With Intoxicated, hit two moves to 1.6975969436s and Full cast uses the later
2.280s gate. The December 21 Global export confirms these gates on timelines
56 and 57. During Intoxicated, ending at hit two requires a higher-priority
interrupt such as Deflect. Drunken Poet, World to Sword and End of Gale have
the same entry priority as Dragon's Breath and must wait for recovery.
Soaring Spin offers **0s · dodge** at the start
of its response window. An immediate interrupt spends Vitality and can dodge
an attack only at that instant. Hit 1 is at 0.794697005s, and the modeled
interrupt gate is at 1.181818182s. Existing one-hit steps and their shortcut
end at the gate, where ordinary follow-up rules apply. Full cast retains both hits.
The December 6 export lists Emerald Dewtouch's third-hit recovery at
0.769230769s. Full cast uses that gate. The earlier saved third-hit cut still
uses the original heal timestamp and requires a follow-up.
The older simulator presets supply additional named follow-ups for Flute of
the Tide, Dragon's Breath, Sober Sorrow, and Inner Track Slash.
`afterWait` preserves the exact authored Soaring Spin follow-up in the Kite
Dodge presets and the Flamelash follow-up in the Wind no-dodge preset.
Bundled rotations with a cross-weapon interrupt are flagged by the editor.
The editor displays DPS for the authored sequence alongside the invalid
rotation warning.
This model uses recorded Normal/PvE permissions and does not resolve further
game-specific priority overrides, input buffers or PvP differences.

Timing and hit-count variants live on the base cast. A point's optional
`route` stores its previous skill ID and differences from the base record.
The rotation picker lists historical shortcuts that change the cast or add a
follow-up immediately after the base skill. Selecting a shortcut applies the
same timing or hit outcome as loading its old ID. The former combined Inner
Balance Strike III shortcut inserts its two configured casts. Wind's Rodent and Combo shortcuts select
complete alternate casts and preserve their companion or combo-stage actions.
Routes use the original skill name and short name. The editor shows the
timing label separately and omits the timing control for full-cast-only skills.
A direct action's interrupt route defaults its cast duration to that action's
time. A sub-action interrupt route keeps the composite's own duration model.
When the endpoint exists only on an alternate cast, use `interruptRoutes`.
Each entry's `event.action` indexes the alternate cast's action list.
A complete direct alternate may set its own recorded recovery duration.
For composites, `event.segment` selects a zero-based component in the
flattened alternate cast, and `event.action` indexes that component's actions.
The timing label includes the nominal duration of the preceding components.
`event.fromSegment` starts that count at a later component, as Drunken Poet
does to show the strike timing without its conditional Drink.
Routes with the same timestamp remain separate choices through their saved IDs,
as with Bursting Nine's 14-hit and 18-hit routes.
Action indexes in a route refer to the base actions, and inline entries replace
or add actions on that route. This preserves delayed actions, cooldowns and
attachment indexes for older rotations and overrides. Loading a saved variant
selects its base skill and point. Ending an active cast early requires a legal
interrupt, including timing options backed by a legacy route. Compare the selected time
with ordinary recovery on the same clock. Use the selected component's
recovery for a component endpoint and the resolved route's recovery for a
standalone cast. A shorter sequence can end normally before the longest
sequence ends. Its endpoint then permits a wait or a weapon switch.
Skill definitions with a single modeled
cast retain that cast's source-supported duration.
The `legacyMissSkillId` routes old saved Emerald Barrier and Cyclone Waltz
return misses to their base skill with Force Miss and preserves the previous
action indexes.

Avalanche uses Global Lite 1afd39d3 carrier 20401014, graph 11, node 164
(`skill_20401103_new_3`, demo_char clip 485664 at 1.1×). Both sweeps
use the female right-hand weapon track with forward travel removed.
The release path adds that travel once after the charge recoil. The
aligned horizontal projections sample cylinders 523489 and 523490 and
sphere 523491 about every 5 ms. Remove the reference dummy's 0.5 m
padding before applying the target radius at runtime. This approximates
level combat without automatic approach or animation blending.
C1 and C2 can miss independently. The late sphere also belongs to C2
and cannot deal a third hit. At 1 m, contact occurs about 0.394 and
1.066 s into release. At 4.5 m only C2 lands, and at 6 m both miss.

Keep 2.168 and 2.85 s as full-charge interrupt keys and 2.318 s as
the legacy one-hit key. Hit cancels follow actual overlap. The one-hit
route uses the first sweep with its own 2 s charge. Riposte removes
2 s on that route and 1.85 s on the full cast.

Each Burning Heart stage offers both direct-hit markers in its slam segment.
Charge speed changes the cast-relative time of the markers. Legion Summon's
1s timing coincides with its existing Iron Guard application.

Global 27bf9ab8, `AL.skill.qishu` 2300075 graph 22 schedules an unbound
2.6 s delay at 0.8 s. The startup cancel retains that event. Cutting off
before it suppresses both the buff and the ripples. At unit speed the
distance buff starts at 3.4 s and lasts 12.4 s. The full cast ends at
3.3 s, so its next input can precede the buff.

The initial strike selects at 0.9 s. The following buff invokes
`AL.behavior.buff["2300075_attack"]` at 3.4, 5.9, 8.4, 10.9 and 13.4 s.
Each invocation excludes already selected targets from subsequent slots.
One stationary dummy supplies at most one strike per invocation. Both
direct and triggered actions use `targetSamples` to check the current
center distance strictly below 20 m. The delayed 1 m search stays centered
on the selected dummy's stored position. Movement during the 0.4 s delay
can change the damage bonus but cannot retarget the strike. The NPC
dispatches (230007503) are scheduled at 1.3 s for the full cast and
3.8, 6.3, 8.8, 11.3 and 13.8 s for the following strikes.

The full cast also releases an expanding ring at 3.187 s (timeline 2665,
graph 28, NPC attack 230007504). Its timer persists across the next input.
Sample center distance at release, then check immediately and at the
configured 30 ms interval for up to 1 s. At elapsed time t, contact requires
`0.25 + 40t < distance < min(20, 2 + 40t)`. Resolve only the first overlap.
The simulator uses the configured timer clock. The game advances by elapsed
callback time, so individual live ticks can differ.

Leaping Toad uses the user-confirmed 1.15-second lunge-hit cancel before
Deflect in the authored presets. Full cast uses the 2.333095643s Normal
hit-recovery boundary for the modeled two-impact input (2300053).
Bolt VCs/basic attacks have incoming priority 1; its Q,
Special, Tab and charged attacks have priority 2, equal to Toad. All select
the ordinary low-priority code-3 MOVEPOST/POST gate because the high-priority
route requires a strictly greater value. None replaces Deflect at the authored
1.15-second lunge-hit cancel. The exported
ordinary recovery marker is relative to hit recovery, not a 1.2-second cast.
Source: the datamine repository's `notes/skill-state-timing.md` and
`reports/leaping-toad-state-transitions.md` (Global Normal lunge configuration).

The December 12 Global Normal export gives both Bolt VCs incoming priority 1
and outgoing priority 2 from SkillRelease. Actions 20205201 and 20204201 set
it in graph 1 before the normal and Lethal routes diverge. The Lethal hit
records 20205202 and 20204202 share those actions. The selectable parent owns
the window so both branches reject early Toad and admit Deflect.
Whaledraft models Quick Drink 209020061 (timeline 148, graph 14 at zero,
0.68s recovery). It has the same 1 incoming and 2 outgoing priorities.
The held drink 20902006 uses a different action.

Blue Charged uses 20205001 at incoming priority 1. Its release at 0.2s
sets 9 and the loop's 0.755s marker sets 2 at 0.955s from input. Blue Tab
uses the Global 0.7083333333333334s MOVEPOST and the 0.2225593975s ordinary
contact. The conditional 1.1s attack belongs to a separate effect.

`triggerPing: true` opts a triggered skill into paying the rotation ping when
it is dispatched; ordinary triggered effects remain latency-free unless they
declare it. Composite parents and components must declare exemptions
deliberately to avoid charging latency twice. Component selection happens
before its ping gap; modifiers and start-bound requirements resolve at the
actual delayed start.

A trigger action with `queueTime` is accepted at that earlier local time and
executes at its normal `time`. `sourceEffect` and `queueRequirement` are
checked when the input is accepted, so a queued execution may occur after the
tracked source state expires. By default a queued trigger extends the owning ordered
row's effective cast through the queued skill's delayed start and completion;
its `time` is the execution marker, not the queue-acceptance marker.
Set `queueExtendsCast: false` for independent assists. Interrupting before
execution cancels the pending trigger, while the resulting attacks can
outlast the player cast.

### Tags and martial-art context

- `DirectDamage` and `DOT` distinguish direct hits from periodic damage.
- `Triggered` and `SubAction` hide internal skills from the castable selector.
- `MartialArts` is the broad All Martial Arts scope. Singular `MartialArt` is
  a narrower attunement tag; they are not interchangeable.
- `MartialArtEffect` identifies secondary martial-art effects. Such effects can
  also carry `MartialArts`; use the actual intended bonus scopes.
- Use `VariedCombo` consistently. Tags are exact and case-sensitive.
- Every castable `MartialArts` skill declares canonical `martialArt` and physical
  `weapon`. Triggered components omit them to inherit context without switching
  the active weapon. General and Mystic skills do not switch martial arts.

`martialArt` requirements match the canonical martial-art tag on the action.
`equippedMartialArt` checks an ID in either equipped slot. `currentMartialArt`
and `currentWeapon` inspect active timeline state; these are distinct questions.

Attunement `tags` are ANDed; a nested array is an OR group. `excludeTags` rejects
matching actions. Use the shared matcher for damage and healing.

A castable skill may hand its damage to `Triggered` component skills, and matching
runs against the component that actually deals the hit. A component that continues
its parent's hits must therefore repeat the parent's skill-category tags
(`Charged`, `Special`, `MartialArt`, `Light`, `Heavy`, `VariedCombo`, `Pursuit`).
Piercing Dart's seven `PiercingDartSweepN` hits repeat `Heavy` and `Charged` for this
reason. `MartialArtEffect` marks a separate summoned attack rather than a
continuation, so it is deliberately exempt. Trigger actions do not inherit parent
tags. `tests/attunement.test.ts` checks explicitly authored component categories.

Scarlet Spin Resonance uses `MartialArt`, including lower-tier cadence summons.
Dreamwrought Bubbles Resonance uses `Heavy` and `Charged`. Both also carry `Umbrella`
and `ReturningUmbrella` for weapon and returning-umbrella bonuses, without parent
identity tags. They share `skillBreakdownCategory: "Resonance"`.
Saved skill overrides migrate the former shared Resonance and summon definitions
to both routes, preserving customized damage and summon actions.

A Scarlet Spin throw that spends Fragrant Song also crits the Resonances that throw
summons, both the returning umbrella and its perfect catch. A throw spends the buff
at its own start and the next throw starts on the same instant its catch fires, so
neither "Fragrant Song is up" nor "the newest throw" identifies the owning throw:
a nested trigger reports the cast as its source, and the spent buff is already
gone. The throw therefore clears and re-primes the hidden `FragrantSongResonance`
marker at its own start, gated on Fragrant Song at skill start, and `Resonance`
carries the crit as a modifier on that marker. The clear scopes the bonus to one
throw, so its duration only has to outlive that throw's own Resonances. It is
causal, not timestamp-based: the catch trigger precedes the next throw's trigger in
the action array, so the catch's Resonance resolves before the next throw clears
the marker.

Attack categories are independent, not exclusive. A charged attack carries `Charged`
plus the attack it charges: `Charged` and `Heavy` for Avalanche, Burning Heart, and
Piercing Dart; `Charged` and `Light` for Snowparting's charged light. `Charged` alone
is for a dedicated charged move that is neither, such as Vile Condemned.
Grave Frost is a charged light attack, not a Varied Combo: it carries `Charged`
and `Light`, without `VariedCombo`, so Varied Combo bonuses do not apply.
Exquisite Scenery T6 requires the hit's `ThundercryBlade` tag alongside a light
or heavy charged attack or Varied Combo. Equipping Thundercry Blade does not
grant the bonus to another weapon's attacks.

### Requirements and dynamic values

Requirement arrays are AND groups. `operator: "or"` supplies alternatives,
including nested AND arrays. `operator: "not"` takes exactly one operand.
`self` checks buffs or active tier/setup conditions; `target` checks debuffs.
`skillTag` checks the action's tags. `targetType` matches the rotation's
`targetType` practice target. Player has no preset HP or Qi. Gate NPC and boss-role mechanics with a negated Player requirement so they still apply to all dummies. A positive Boss requirement selects only the Boss category. Tracked-effect `stack` means at
least that many stacks; `"max"` means its resolved maximum.

`battleStarted` is true only at or after the fight-start anchor, so a rule can
exclude prepull. Target debuffs and DOTs are already rejected during prepull; use
this for a self effect that should only accumulate in-combat, such as a hit
counter. An action-level anchor opens the fight on its own resolved time, so an
action sharing that instant with the anchored hit is already in combat.
The requirement reads the event loop's live battle flag, independently of damage
ownership. Delayed follow-ups from prepull casts can apply target effects and
satisfy `battleStarted` once the anchor has opened combat.

Numeric targets include `resource`, `distance`, `enemyCount`, `selfHPPercentage`,
`targetHPPercentage`, `targetQiPercentage`, and `endurancePercentage`.
Comparisons support `>=`, `>`, `<=`, `<`, `==`, and `!=`. Use `amount` for a
constant or `compareTo` for another numeric runtime state. HP/Qi percentage
parameters use percentage points, whereas stored HP/Qi ratios use 0–1.
`endurancePercentage` is current Endurance against its own maximum; it is absent
while Endurance has no tracked maximum, and an absent value never satisfies a
comparison.

Supported dynamic-value contracts include:

| Function                     | Contract                                                                                                                                                                                                |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `segment`                    | `param1` is the input, `param2` the ordered thresholds, `param3` the results; results have one more entry than thresholds.                                                                              |
| `switch`                     | `param1` selects a key in `param2`; `fallback` covers initial expansion or an unmatched key. Tier/setup conditions can supply boolean keys.                                                             |
| `multiply`                   | Multiply parameter `param1` by scalar `param2`; numeric strings are accepted.                                                                                                                           |
| `byStack`                    | `param1` names the tracked effect, `param2` is the per-stack amount, and `target` defaults to `self`. In a modifier, the value is frozen for the cast.                                                  |
| `segment` on `enduranceLost` | `enduranceLost` is Endurance **currently below its maximum**, snapshotted per damage action: at 50 of 120 it reads 70. Recovered Endurance counts as un-lost again. It is not a running total of spend. |

`segment.mode` is `LowerBoundInclusive` by default: equality enters the next
interval (`[lower, upper)`). `UpperBoundInclusive` keeps equality in the preceding
interval (`(lower, upper]`). Unknown modes do not resolve. Omitting the mode
preserves version-3 overrides and existing migration behavior. For example:

```json
{ "function": "segment", "param1": "distance", "param2": [2, 3], "param3": [0.02, 0.03, 0.04] }
```

The default selects 0.03 at exactly 2 and 0.04 at exactly 3. Do not change
boundary semantics while simplifying a definition. `actionTime` refers to the
original cast/action time, allowing a segmented modifier to move different hits
by different offsets. Timing resolves as
`max(0, originalTime + sum(castTimeModifier)) × product(castTimeMultiplier)`.
Switched cast times and action `time` fields are locked at cast start (at each
component start for multi-action skills), before timing modifiers. Queued action
events and action anchors use those resolved times. Switched action values can also
use `resolveAt: "skillStart"`.

### Actions

| Type                                            | Important semantics                                                                                                                                                                                                                                                                        |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `damage`                                        | Independent `phyCoef` and `attrCoef`; omitted coefficients are zero. `attrBonus` applies only to the primary attribute. `rateRoute` selects the outcome set and `averageAttack` pins the attack to the range average. See [damage formula](damage-formula.md#per-outcome-damage).          |
| `heal`                                          | Uses `phyCoef` and `silkbindCoef`; restores Self HP and reports excess as overhealing. Uses mean attack for expected healing and separate channel rolls when sampled. `HOT` identifies healing over time.                                                                                  |
| `apply`                                         | `value` is an effect ID; `target` is `self`, `target`, or `player`. Default stack is one, capped by the definition. Action duration overrides definition duration. A `target` application before the fight-start anchor is rejected.                                                       |
| `consume`                                       | Removes one stack by default, or all with `stack: "all"`. `value: { operator: "first", operand: [...] }` selects the first available effect.                                                                                                                                               |
| `extend`                                        | Adds `duration` to an existing expiry; missing, expired, or permanent states are unchanged. Use `duration`, not `extension`.                                                                                                                                                               |
| `trigger`                                       | Starts another skill at the event time without spending sequential cast time. The triggered skill's cooldown still applies. `sourceEffect` names a self effect whose application source must match the trigger row's source, preventing a delayed chain from attaching to a later refresh. |
| `interrupt`                                     | Marks an interrupt timing in the cast's timetable. Optional `interrupt` metadata can name follow-ups or supply a display label. The marker has no combat effect.                                                                                                                           |
| `clearCD`                                       | Resets the named skill/application cooldown. Optional positive integer `charges` restores only that many spent skill uses; `seconds` instead reduces pending recovery timestamps by that duration, clamped to the current time. Do not combine `seconds` and `charges`.                    |
| `setResource`, `addResource`, `consumeResource` | Replace, add, or subtract numeric resource `amount`; consumption accepts `"all"`. A consumption that actually reduces a resource with a `resourceSpendRegenDelay` also suppresses its regeneration for that delay.                                                                         |
| `setHP`, `takeDamage`                           | Set absolute Self HP or subtract absolute incoming damage.                                                                                                                                                                                                                                 |
| `setTargetHP`, `setQi`                          | Set target ratios. Qi reaching zero applies Exhausted; its expiry restores Qi through data.                                                                                                                                                                                                |
| `emitEvent`                                     | Dispatches a named targeted accumulator check, not a general combat-event broadcast.                                                                                                                                                                                                       |
| `replay`                                        | Multiplies recorded final damage by `coef`, bypassing the formula and damage events. Requires a `Replayed` skill.                                                                                                                                                                          |
| `resolveRecording`                              | Effect expiry action that settles the matching recording activation.                                                                                                                                                                                                                       |

`reapply: false` leaves an active effect untouched. Otherwise applications add
stacks; definition `refresh` decides whether expiry resets. An application
cooldown can reject the attempt. Trigger applications may add conditional
`additionalStack`. `player` applications fill self then teammates up to
`groupSize`, then replace the earliest-expiring recipient copy.

For `consume` with `first`, `resolveAt: "skillStart"` remembers the selected
effect. If it expires before consumption, do not fall through to another one.

### Cooldowns, components, and attack responses

An `extend` action may set `maxRemaining` in seconds. The extension cannot
raise remaining lifetime above that cap, and never shortens an existing longer
lifetime. Tracked expiry and periodic scheduling use the same capped result.

`cooldownGroup` shares readiness across skill definitions; otherwise the skill ID
is the key. `cooldownUses` with default `cooldownRecovery: "window"` grants uses
within one window. `"independent"` gives each spent charge its own recovery.
Shared definitions must agree on capacity and recovery mode. Modifier changes
do not move already-pending recoveries. Explicit casts wait; unavailable triggers
are rejected. Generated waits are output only, not saved rotation steps.
Skill modifiers can override `cooldownUses`, using the same last-matching-rule
precedence as cooldown duration. Spring Sorrow has one charge without Blossom
Barrage, two at T0–T5, and three at T6; readiness and cooldown reductions resolve the same
capacity without replacing pending recovery timestamps.

`subAction` is an ordered list of `{ value, requirement?, fallback? }` references.
The parent runs first. Each component spends cast time but retains parent
attribution. Select primary/fallback at dispatch and lock that selection.
Equal-length value/fallback arrays lock the whole sequence from one check.
Conditional candidates must be leaf components; unconditional nesting is allowed.
Reserved action slots keep attachments stable when alternatives differ, and
attachments to unselected actions are skipped.

`silent: true` components have no actions, cooldowns, attack responses, or
skill-start notifications. `waitForRequirement: true` requires a silent,
unconditional prefix; see [readiness after charging](rotation-event-loop.md#readiness-after-charging).

`attackResponse` declares `onSuccess`, optional `endMargin`, `durationFrom`, and
`perAttack`. Use `starts` with `duration` to give a cast independent windows at
fixed offsets in seconds. Their lengths are independent of blocking cast time.
An incoming hit within a window is avoided and triggers success
at impact, preserving the defensive cast's attribution/context. Default success
is once per window; `perAttack` permits every incoming hit. No incoming
attack means no success reward. `durationFrom` shares a response window without
forcing the same blocking cast duration. Full alignment rules are in the
[event-loop reference](rotation-event-loop.md#incoming-attack-readiness-and-success).

Rippling Dew uses the shared Normal action `21001105` at incoming priority 2.
The melody IDs 21001106 through 21001108 have no attackline. The release starts
timeline 676 and sets outgoing priority 1000 in graph 1, node 82. The three
melody choices share that lock through ordinary recovery.
Each modeled route includes the 0.566-second QTE window start and the drumbeat
window starts for that rhythm. Each window lasts 0.5 seconds. The rotation
selects the rhythm and uses the exported beat clocks as fixed offsets. Toneflux
uses those offsets with its existing zero blocking cast time.

## Effects and Inner Ways

Skills carry no `description`. Source record ids and the reasoning behind a skill
belong in this document and the per-path draft notes, not in the data the app
loads. Buff and debuff definitions do keep a `description`, because the timeline
shows it as a tooltip, and those describe how the effect behaves rather than
citing a source id.

`badgeColor: "red"` selects the red timeline effect badge independently of the
definition's source file. Omit it for the default badge; DOT styling takes precedence.

`duration`, `maxStack`, `cooldown`, and `refresh` control tracked-effect lifetime
and application. `effect` supplies action-time rules. `stackEffects[n - 1]`
replaces `effect` at stack n and must contain the **complete cumulative value**,
not an increment. Provide entries for every reachable stack count.

`global: true` contributes always-active setup rules without a tracked buff.
`shared` identifies party-shared debuffs; `showCoverage` requests coverage output.
`hidden: true` marks an internal bookkeeping effect that drives the simulation but
has no counterpart the player reads, so the timeline omits it. Use it for counters
such as the Stonesplit Strength `Cadence` and the Dust Phantom Umbrella summon
cadence, which would otherwise appear as meaningless buff plates. The effect still
resolves normally; only its display is suppressed.
Internal self-buff counters may declare `parentEffect: "BuffId"` to follow that
buff's lifetime and source attribution. Parent refreshes preserve the counter's
stacks while updating its expiry/source; parent removal, expiry, or replacement
removes its counter. Use `onMaxStack` for count-based threshold triggers rather
than a damage/healing accumulator. Wind uses separate counters for ordinary and
Enhanced Rodent Rampage so progress cannot transfer between activations.
Permanent seeded effects are not consumed and merge with later applications.
Canonical conditional rules use `{ requirement: [...], effect: {...} }`.

`{ target: "EffectId", modify: {...} }` modifies a definition. Scalar fields
override; `modify.effect` appends to the existing effect array. Requirements gate
the modification. Setup `buffDurationBonus` scales resolved self/player buff
duration and uses the applying skill's context, including indirect applications.

Inner Way tier selection is cumulative from T0 through the selected tier.
Entries contain `effect`, reactive `trigger`, or final-damage `listen` rules.
Damage triggers run in tier order, so a later rule may observe a stack applied
by an earlier rule on the same hit. `tags` control path eligibility; unassigned
Inner Ways remain usable in Mixed.

Every Inner Way and set declares `altersTimeline`. Keep it true whenever timing,
triggers, resources, stacks, effects, healing, cooldowns, or DOTs can change.
Only event-invariant damage/stat changes may reuse a baseline timeline. Script
and other setup comparisons must follow the same rule.

### Stat effects

Use `rawStat` for permanent progression/gear/Inner Way bonuses and flat talent
attribute attack, before talent scaling. Temporary conditional buffs stay in
their ordinary stat stage. `stat` changes ordinary stats; `effectiveStat` changes
derived contributions. Do not duplicate calculations in UI components.

By default, talent formulas read immutable raw stats, including flat attribute
talents but excluding later talent/food bonuses. Use raw source names for STEADY
rank conversions; native dynamic combat passives need explicit action binding.
A formula source may be a stat name or `{ "max": ["body", "power"] }` to select the higher source value from the same stat snapshot. All named sources must be finite numbers. Formula values compute `source × multiplier + offset`, or `floor(source / step) × multiplier + offset` when a positive `step` is authored. `resolveAt: "action"` keeps dynamic combat-passive formulas live instead of freezing them against raw talent inputs. The formulas support optional `min`,
`max`, and explicitly justified `round`. See the [stat pipeline](stat-pipeline.md)
for effective-source resolution and final-value overrides.

Damage categories such as `dmgBonus`, `baseDMGBonus`, the Mechanism category's
`globalDmgBonus`, `dotDamage`, and per-channel bonuses are not interchangeable;
use [damage-formula.md](damage-formula.md) for their order and scope.

### Triggers, accumulators, and recording

`skillEnd` triggers on setup effects, Inner Ways, and tracked self buffs run at
the existing cast-completion event. They inspect live completion-time state and
the completing skill's own tags, reuse ordinary trigger actions and cooldowns,
and run after the cast's same-time final actions but before the next ordered
cast. Composite casts dispatch once at their resolved end; timing changes and
queued continuations move that event. Silent components and casts cut off by
Battle End do not dispatch completion effects. No displayed action is added.
Seasonal Edge retains its specialized `onCastEnd` callback and its original
priority; ordinary `skillEnd` dispatch follows it at the same timestamp.

Ordinary Inner Way triggers default to `damage`; supported event-specific setup
rules include `heal`, `takeDamage`, `skillStart`, and `attackResponse`.

Skill-start triggers run after cast acceptance but before timed actions, including
empty and triggered skills, excluding silent components and periodic rows.
Use `attackResponse` for successful defense rewards, not attempted cast start. The
`PerfectDodge` variants and `DeflectSuccessful` set `attackResponse.fallback`, so
their response rewards resolve at cast start when no incoming attack is selected.
Ordinary `Deflect` starts at its scheduled time. An incoming attack during the
cast triggers `DeflectSuccess` once, restoring 3 Vitality plus 1 at Fury Harvest
T4 or higher. A cast without an overlapping attack grants nothing.
Ordinary forward `Dodge` aligns its defensive window to an incoming attack and
requires an overlapping hit for rewards. The window is 0.20 seconds, or 0.25
for Gauntlets (the lower bound of the reported 0.25–0.30 range). The weapon's
cast time separately determines when the next ordinary attack can start.

`effect.criticalHealingStacks` defines a recipient/caster critical-healing stack
pair. Cumulative tier records patch `recipientBuff`, `casterBuff`, `duration`,
`maxStack`, `receivedPerStack`, and `dealtPerStack`; optional `lowHPThreshold`
and `additionalLowHPStacks` apply only to tracked Self HP. Restoring Blossom is
the current user. Its records are based on global source Inner Way 352 and
buffs 10235210–10235219 in the 9 November export. Nurturing's exported tooltip
explicitly refreshes duration on stacking. Display definitions in
`buff/silkbind-deluge.json` supply labels; the stack mechanic supplies numerical
effects, avoiding a second timeline application.

The existing critical-healing resolver owns this state alongside Ivorybloom.
Heals use the pre-action state, then advance each recipient from its critical
outcome. Group heals resolve all recipients before applying their stacks.
Player-target HOTs retain their assigned recipient index. `healingReceivedBonus`
is a calculation-time effect in the separate final received-healing bracket;
`healingBonus` stays in the ordinary additive outgoing bracket. See the
[healing formula](damage-formula.md#healing) for the ally-HP limitation.
A trigger's `cooldown` is independent of the cooldown of its actions. A setup
effect's `trigger` may be a single rule or an array of rules that each react to
their own event; each rule keeps its own cooldown. An active self-buff may
declare `trigger` with the same event and requirement contract as a setup trigger.

A trigger's `action` may be one action or an ordered array. Array actions run in
order within the single pass that fires the trigger, so a `consume` placed before
a `trigger` completes before the triggered row is queued. Timestamp ordering
cannot express this: two damage actions sharing a timestamp both resolve before
either queued row runs, so a buff consumed inside the triggered skill would still
be present for the second action. The cooldown is stamped once after the whole
pass. `DivinecraftSolidFoundation` uses this to spend the buff on the hit that
unleashes it, so a multi-hit skill cannot trigger it twice. Buff triggers run after the ordinary
Inner Way triggers on damage/heal/take-damage events. `oncePerSkill: true` on a
setup or buff trigger accepts only the first damage action of each stage,
including composite components; it excludes probability-weighted expected proc
rows. It does not treat a later hit as the first when the buff appears mid-stage.
Rodent uses this with `additionalStack` to count Infernal/Mortal stages twice.
`hitWindow: { count, seconds }` counts eligible damage timestamps, includes the
lower time boundary, and keeps receiving hits during cooldown. Expected rows
carrying `hitProbability` do not count, even at probability one; sampled actual
hits do. Heal and non-damage actions never count.

`damageOutcome` rules run after the resolved outcome and affect later hits.
Insightful Strike restarts its configured decayDelay (seconds) on each eligible
Affinity outcome; failed outcomes leave that deadline unchanged.
They can use a decaying outcome resource with `gain`, `decayRate`, `threshold`,
and required `resetTo: 0`. Expected and sampled tracking are separate. Retain
correlated expected states except for the shared tiny-state rule: individual
probability below `1e-5` and matching 0.1-second timing buckets merge with every
numeric state field probability-weighted, including Focus and stacks. Insightful
Strike instead merges all tiny resulting branches within each Concentration
activity category without timing buckets, favoring calculation speed. Sampled
states remain concrete. Specialized random-outcome and
accumulator contracts are documented in [system architecture](system-architecture.md).

Buff accumulators can listen for damage or overheal, perform named checks,
limit successful triggers, and snapshot attack-based thresholds on application.
Each recipient's overhealing contributes separately. A finite listener budget
stops new triggers without ending the buff; refresh/reset semantics belong in
the definition. `group: true` heals use party recipients, not enemy count.

A final-damage listener supplies `parameter: { damage: "event.damage" }` to a
`Replayed` skill. Requirements use that hit's tags/state; the listener cooldown
starts only after it successfully spawns the skill.

A timed effect can instead declare `recording: { event: "damage", requirement?,
action: { type: "trigger", value: "ReplaySkillId" } }` and an expiry
`resolveRecording` action. Expiry or reapplication closes the old window before
spawning its replay. Hits exactly at expiry are excluded; empty windows produce
nothing. Replay coefficients apply to final source damage and cannot recurse.
An `apply` action with `resetRecording: false` preserves recorded damage and source
action IDs while refreshing expiry; a new activation ID invalidates the old expiry event.
A replacement credits the replay to the cast that closes the window. A timer expiry credits it to the application that scheduled that expiry.
Recording windows are not extended with ordinary `extend` actions.

`damageGroup: { id, name }` assigns Inner Way damage to a runtime breakdown
owner instead of an explicit cast. `collectBoostDamage` names the enabling
buff for counterfactual attribution; delayed applications use
`boostDamageSource` to retain that cast's ownership. Neither changes persisted
rotation steps or the damage formula.

Replay-only effects use numeric replayDmgBonus, evaluated after source damage
and the replay coefficient. Wildstride (Draught) is its sole authored source.
Ordinary damage and healing ignore this field; normal damage bonuses are not
reapplied to replays.

### Periodic and chance-applied effects

`periodic` separates cadence from lifetime. `interval` must be positive;
`firstTick` defaults to it and may be zero. `resetOnRefresh: false` preserves
cadence; true restarts it. `tickOnExpire: false` excludes the exact expiry tick;
the default endpoint is inclusive. No duration means ticking until removal or
combat cutoff. Resource `amountPerTick` adds to `amount` by zero-based tick index.

Authored DOT timings store effective wakeup delays, already adjusted for the
33 ms native timer wheel and Lua deadline retry. For the adopted aligned-clock,
timely-polling model, a request rounds down to a wheel slot; an early wakeup
retries with the 34 ms Lua minimum, which rounds to 33 ms. Thus 500 ms becomes
528 ms, 1,000 ms becomes 1,023 ms, and Hellfire's 100 ms drain becomes 132 ms.
Apply this to positive initial delays as well as intervals; do not quantize
these effective values again in the scheduler. This model comes from the CN
client implementation; identical live Global server behavior is not established.

Dragon's Breath uses the Global December 11 Normal and Grey buff durations
(`a88da978`). Both burns tick immediately and then every 528 ms in the
simulator. The debuff can still be extended after the last scheduled tick.

| Burn (buff ID)                  | Lifetime | Last initial tick | Extension per application | First-hit / full-cast ticks |
| ------------------------------- | -------: | ----------------: | ------------------------: | --------------------------: |
| Enhanced Combustion (230003202) |      8 s |           7.920 s |                     1.5 s |                     16 / 21 |
| Smolder (230003203)             |    3.9 s |           3.696 s |                       4 s |                      8 / 23 |

Reapplying an active burn adds time to its existing expiry and preserves
the next tick. A fresh hit at or after expiry starts a new series. The
second direct hit and its endpoint together add two applications, giving
3 s for Combustion or 8 s for Smolder. Drunken Poet's Combustion Explosion
adds one 1.5 s extension. The 528 ms interval approximates observed tick
spacing. The exact live server expiry boundary remains unmeasured.

Deluge Smolder lets Intoxicated expire before the third Dragon's Breath.
Check Qi crossings against the individual strike and explosion events
when retiming the combo. The last single Poet hit follows the final Deflect.

Strategy Enhancement (export level 5, entry 305) refunds 4 Vitality on the
fifth Poet hit. The refund resolves at impact, separately from the shared
damage-event payout and Turnaround's cast-time refund.

Consuming/removing the last stack cancels future periodic actions. A DOT deals
one copy per active tick, independent of stack count, and ignores flat bonuses.
Use ordinary expiry actions for delayed non-DOT attacks. Future ticks inherit
the cast that refreshes or extends the effect. A DOT row still counts as a
`damage` event for `trigger` rules, so a rule that reapplies the same DOT must
require a non-`DOT` hit; `data/dot/divinecraft.json` does this so its burns
cannot sustain themselves.

`onMaxStack: { consume: "all", trigger: "SkillId", triggerTags?: [...] }`
consumes the effect and cancels pending ticks before spawning the threshold
skill. Overflow produces one burst; later actions cannot see the threshold
stack. `triggerTags` affect only that spawned instance.

Reactive `addResource` actions also accept `chance`: expected timelines multiply
the resource gain by its probability, while sampled timelines roll the gain once.
Threshold requirements still read the resulting resource value, so this does not
represent a distribution of downstream buff outcomes.

Action `chance` accepts a number or supported dynamic value; finite results are
clamped to 0–1, invalid results rejected. The supported expected periodic case
is a refreshing target DOT applied by non-DOT damage with preserved cadence;
expected threshold payloads are damage-only triggered skills without cooldowns.
Trigger `apply` actions may use an array of effect IDs to share one proc roll.
Bitter Seasons uses this for its five-second Poison and ten-second defense debuff:
applications add and refresh each effect's own stacks; Poison always deals one
0.02-coefficient tick regardless of stack count. T3 incoming-hit procs retain
10% chance even when T4 raises outgoing-hit chance to 15%.

Chance-applied nonperiodic target debuffs support unconditional damage effects.
They reuse the periodic tracker's stack/expiration distribution. Damage resolves
at each possible stack count before weighting, rather than applying average
stacks to a nonlinear formula. For a grouped DOT/debuff application,
tick damage uses the debuff distribution conditional on that tick occurring;
the shorter DOT lifetime can restart its cadence while debuff stacks persist.
Poison uses the same expected battle-clock alignment as Weeping Blood, limiting
it to one probability-weighted tick per 1.023-second battle-clock boundary. Its linked defense-debuff
distribution uses the same clock; sampled simulation retains exact application
cadence. This approximates Poison tick timing, not its application chance.
As with other shared-clock DOTs, this can change damage-triggered cooldown and
resource feedback. In particular, many tiny exact-cadence tick weights can occupy
the shared Vitality cooldown; grouping them changes expected Vitality and can
therefore change the Mystic damage penalty even when raw Poison damage barely changes.
This is not joint tracking of unrelated chance systems. Keep this support
boundary when extending data.

`reductionGroup` in a damage effect groups party-shared defense and Physical
Resistance reductions. Each field takes its strongest reduction within the group.
Bitter Seasons' existing global T1/T6 controls therefore supply permanent maximum
stacks without adding a second defense reduction to local Poison procs; a local
T6 debuff can still supply its five-stack resistance reduction alongside global T1.
Existing saved global-debuff IDs remain unchanged. Bitter Seasons tiers opt into
`showCoverage`: reported average stacks use marginal expected stacks at output
actions, and Max Stack Coverage integrates the probability of being at maximum
stacks between applications and expiry,
clipped to the combat window. Coverage never fabricates a guaranteed tracked debuff
or reuses Poison's shorter lifetime. Permanent global copies at maximum stacks report 100% Max Stack Coverage.

`expectedTickAlignment: "battle"` deliberately approximates expected DOT timing
on shared battle-clock boundaries, with no partial ticks; an application waits
for the next strictly later boundary. Simulation retains concrete cadence and
ignores expected-state merging. Runtime `damageScale` and `hitProbability` are
not authored fields. See the [event-loop reference](rotation-event-loop.md)
for probability storage, correlation, and cutoff behavior.

## Deluge Dew and Mending Loom

Dew defaults to zero and caps at 100. The Add Dew rotation event applies a signed change to the current balance. Deluge presets attach a gain of 100 before the opening cast to start combat at the cap. Its base natural
regeneration is 1/s in combat and 2/s out of combat, before regeneration bonuses.
`system.json.resourceRegenerationOutOfCombat` supplies the prepull rate; the
existing natural-resource integrator applies modifiers and splits at combat
start. These rates add to skill-generated Dew rather than replacing it.
Emerald Dewtouch's
three healing contacts grant 3/5/12 Dew. Cloudburst Healing, including its cancel,
grants 20 at cast start. The Panacea Fan water-clone talent grants 2 per received
Cloudburst tick; Royal Remedy adds 1 at T0, replaced by 3 at T1 (alongside its
existing 2 Vitality). The model retains its existing assumption that Self stays
within the clone's range; party size never multiplies these personal gains.

Morning Drizzle spends 50 Dew. Endless Cloud and its cancel spend 100, reduced
to 50 by Royal Remedy T4's existing `resourceCostMultiplier` mechanism. These
fixed costs override the ambiguous exported "consume all" text, as confirmed by
the user. Royal Remedy T3 gates Endless Cloud's two Morning Drizzle applications.
New resource actions are appended to the skill arrays at their authored times,
preserving existing action indexes used by saved anchors and attachments.

`required: true` on a numeric `consumeResource` action opts its ordered cast into
the existing readiness wait. A skill's `minimumResources` sets a starting
balance without spending it. The readiness check takes the greater of the
minimum and required costs per resource. Flamelash requires 80 Hellfire and
its drain begins only after activation. Pending resource gains and timed events continue
while it waits. An unfundable cast with no future event is skipped; Battle End
clips unfinished waits. Natural recovery also supplies an exact funding wakeup,
including the shared below-cap regeneration bonus. Triggered casts retain their
existing availability policy.

Herbal Resonance retains the simulator's `EchoesOfAThousandPlants` IDs, including
the automatic Fan QQ alias. Its Dew clock begins 1.113 seconds after buff
application and grants 1 every second. There are 59 grants before the 60-second
carrier expires. A hidden parent-bound periodic effect keeps this clock separate
from the existing healing cadence. Floating Grace removes the mode and cancels
the child's scheduled grants; refresh resets the child's cadence. Existing
explicit recasts refresh the mode; hidden-sword recall/input
variants are not reconstructed by this change.

An explicit Switch Martial Art event into Soulshade Umbrella dispatches the
shared `martialArtSwitch` setup trigger. Its Chill Beneath the Cloak buff grants
2 Dew immediately and then once per second, for exactly 15 grants at offsets
0 through 14, and 5% healing. Both Normal/Grey processed `resourceGeneration`
records agree on that first delay, interval and tick limit. Merely casting a skill from the other
weapon does not impersonate the native weapon-switch skill. Same-weapon switch
events do not grant or refresh the buff. The ordinary switch event still has
its existing zero cast time; the native attack animation/damage is not added.

Mending Loom grants 5 Dew per accepted Herbal Resonance cast, including the
automatic alias, and T1 sets their shared cooldown to one second through skill
modifiers. A hidden permanent accumulator listens to actual `resourceSpent:Dew`
events. It pays out at 100 consumed, or 50 at T3, retaining remainder and paying
multiple thresholds from a single spend. Clamped/unavailable and infinite-mode
Dew are not credited. `accumulator.preserveRemainder` opts into subtraction;
existing accumulators retain their reset-to-zero settlement behavior.

The proc resolves as one combined healing event: `heal.maxHPRatio: 0.1` adds
10% of Self Max HP after the ordinary healing calculation, while `phyCoef: 0.01`
and `silkbindCoef: 0.01` use the shared attack-based healing formula. Only those
ordinary terms roll Critical healing, sampled fluctuation and ordinary healing
bonuses. The percentage part stays outside those multipliers. Native buff
109574 points to calcpoint 2037703 and numerical 20389001; flow 3 sums
`BFB_QX_HEAL` and `ZD_QX_HEAL`. Dedicated percentage-heal/target/final corrections
are distinct; they are neutral in the current model, which has no authored
non-neutral modifier for them. Both components feed Self HP and overheal
collectors together, and a critical ordinary component can trigger existing
critical-healing mechanics. T2/T5 retain their sheet stats.
T6 changes Herbal Resonance's periodic heal to Self plus one eligible ally in
Team/Group mode using `heal.recipientCount: 2`, capped by party size. It does not
multiply that heal by all five/ten players, or duplicate the separate Self-only
combined recovery proc. Limited-recipient heals use the existing single-target teammate
overheal convention. As agreed, allies are assumed eligible; T4's 50% detection
range increase cannot alter results without ally positions or individual HP.

Sources: global source skills 20301055/20301101/20301102/20301121/20602103,
Royal Remedy 351, Mending Loom 354, and raw buffs/passives 10235110–10235113,
10235410–10235414 and 109574 in the 9 November export. Resource 14 is Dew.
The confirmed two-component formula is documented in
`where-datas-mine-internal/notes/mending-loom-healing.md`. Dew clocks come from
`export/dew-generation/2026-11-11_23-33-49-383_+0000-keH3Pw/wwm-skills-normal-all.json`
in that repository. Natural regeneration rates are user-confirmed from both
Normal/Grey configurations.

Regular Fire and Smolder use Floating Grace for its opening damage buff.
Smolder casts Cloudburst Healing in combat. The two World to Sword presets
use Cloudburst Healing before combat to unlock Endless Cloud. Solo also
uses Morning Drizzle for its healing ticks. The Add Dew event fills the
remaining balance immediately before the opening attack.

Calibrate all four Deluge presets on BT19 Fully Relayed Max IB with
Simmering Fish Slices, Fire-Poison and Purewrath at 40 ms. Check Vitality
before each Drunken Poet hit. The fifth hit refunds Vitality only after
paying its cost.

## Resources and rotation records

Resources default to zero unless initialized. Actions clamp to the named maximum
when supplied; Vitality may go negative to expose deficits. Resources without
an out-of-combat rate begin natural recovery at battle start; Endurance keeps
its existing full-clock recovery. `infiniteResources` skips gains, costs, and regen
for those resources. Universal gains belong in `system.json.resourceEvents`.
Apply direct Mystic costs once; triggered follow-ups must not pay them again.

Vitality and Endurance both seed from their own maximum stat at full, in the
preset bundle and the rotation editor. Endurance is therefore always present as
a resource, so `endurancePercentage` and `enduranceLost` resolve for every
character. Grounded Panacea Fan Jump Heavy (20301020) and Hidden Sword
Jump Strike require 35 base Endurance. Pay 10 for the jump and 25 at
heavy activation 0.2 s later. Both deductions restart regeneration delay.
Landing and Deflect preserve both payments.
Damage stays at action index zero for saved battle anchors.

Global PC a88da978 binds grounded Jump (20101021, priority 2) to slot 11
in both Fan and deployed Hidden Sword layouts. For all three grounded
jump attacks, `interruptPriority.entryCommand` governs entry. Keep the
attack's own priority for outgoing interrupts and its ID for movement.
Poet strike five has priority 2 and no MOVEPOST before POST. Jump must
wait until 3.916 s on the Intoxicated clock (4.542 s with Drink).
An early queued input cannot skip this recovery. The deployed slot
replacement for Hidden Sword Jump Strike remains unconfirmed.

#### Soulshade Hidden Sword

Global a88da97870e9fdf9 maps deployment buff 1058041 to slot 100403.
Use the active Echoes of a Thousand Plants effect at cast start for both
manual and Endless Cloud deployments. Combo requirements govern selection.
Action requirements also prevent damage from invalid imported steps.
These attacks are separate from World to Sword's automatic Qi Blades.

Global Lite a88da978 AL.skill.umbrella and the slot input consumer give
four light stages (20601201–04) and three tap heavies (20601206, 08, 09).
Scale level-100 starter values by the numerical ratios for each hit.
Light weights are 0.125, 0.125 + 0.150, 0.150 + 0.075 + 0.075, 0.300.
The last two hits of stage three share a calcpoint. Heavy weights are
0.200, 0.150 + 0.150, 0.200 + 0.300. Use Grey POST for recovery.
Tap heavy includes the 0.2 s selection gate before the 0.400109 s contact.

With Fan equipped, the earliest thrust holds for 0.3 s at 14 Endurance/s
after 0.2 s startup. The 0.01 s branch transition costs nothing. Model
male contact at 0.66506 s (female estimate 0.671992 s). Both thresholds
use the same thrust without a 30-point inherited payment.

The grounded airborne-light and Jump Strike entries assume the same
jump lead and landing estimate as Fan. Their first colliders open 0.2021
and 0.4229 s after activation. Only Jump Strike pays the heavy cost.
POST occurs 0.26 and 0.36 s after landing respectively. Static ranges
and the shared landing model are estimates.

Endurance also regenerates at 10/s and can be spent. Regeneration and
consumption are separate rates held over cast-relative windows, and a direct
spend suppresses regeneration for `system.json.resourceSpendRegenDelay`. See
[Endurance rates](#endurance-rates).

Tracked self buffs can supply `resourceRates`: an array of `{ resource,
regeneration?, consumption?, requirement?, onDepleted? }`. These use the same
rate integration as cast-scoped Endurance, but remain active across subsequent
casts until the owning buff is removed or expires. The last active regeneration
override replaces ordinary recovery; consumption rates add together. Requirements
are evaluated against live self/target state, including target debuff expiry.
Use these requirements for state conditions, not resource thresholds within a
continuous span. Infinite resources ignore these rates and depletion callbacks.

`onDepleted` contains ordinary effect actions whose times are relative to the
exact zero-resource instant. A mode should consume its own buff at time zero;
that cancels pending periodic hits through the existing removal path. Delayed
refund actions can follow. The callback runs once per tracked application and
is distinct from natural expiry or explicit early removal. Those exit paths
must author their own refunds if required. The scheduler inserts clock boundaries
for rate changes and depletion; it does not approximate continuous drain with
projectile ticks. Buff-owned resource rates require live variant simulation.

`enduranceLost` is a net measure, not an accumulator. Cumulative spending has no
general parameter: `row.resourceConsumption` is per-cast, and the final
`timelineResourceSummary` carries gross totals. A mechanic that needs its own
running threshold, such as Wildfire Spark T3's "after consuming a total of 50
Endurance", needs a dedicated accumulator rather than either of those.

Skill steps and explicit Delays are sequential. Attached events are stored
immediately before their anchor and reference zero-based action indexes or
`"start"`; optional `trigger` selects the declared trigger-action ordinal.
A Martial Art event is start-only. Timed encounter events consume no cast time;
`eventTimeReference: "battleStart"` makes their times fight-relative. In the
editor, entering a start time on an event makes that event explicitly
battle-time-anchored; the editor retains its prior action target only as
navigation metadata and the runtime gives `startTime` precedence. Moving a
fixed-time event with the previous/next controls removes the explicit time and
reattaches it to the selected action. `Switch Martial Art` and explicit `Delay`
remain in the editor's Action category and retain their existing action/sequential
semantics. Legacy attached Take Damage records without an explicit battle-start
reference are converted to fixed time during migration; battle-start records
preserve explicit attachments so reattachment round-trips through the editor.
`editableCastTime: true` permits a step duration override before timing modifiers.
`editableCastTime: { effect, max, required? }` makes a step duration the authoritative held
cast duration and mirrors it onto the named self effect. The cap is applied
before anchor timing, editor display, and the sequential scheduler. An omitted
duration uses the configured maximum; `required: true` additionally prevents
an authored/imported step from omitting that duration.
Optional `startup` and `recovery` add fixed time outside that held duration;
the named effect still receives only the hold duration at its authored apply time.
`endOnEffectRemoval` enters recovery when that effect is explicitly removed early.
Resource-rate consumption uses the originating skill's tags for cost modifiers.

Spring Away uses the 2026-10-30 17:30 export's nominal projectile timeline:
0.74s startup, a user-selected hold capped at 10s, and 0.5909090909090908s
recovery. Its 60 firing opportunities follow the authored 2.001s repeating clip,
with nominal contact 0.04s after each launch. Releasing stops new launches but
does not discard projectiles already in flight. Each contact grants 3.4 Blossoms.
The raw carrier's ChargeNode421 specifies 10 Endurance per 1s and interruption
on depletion; the shared continuous resource-rate model represents that drain
and includes Startling Spring's charged-skill cost increase. Depletion removes
the channel effect and immediately begins recovery. Ordinary regeneration resumes
outside the channel. The unresolved opening-strike collider is not assigned a
fabricated hit time or Blossom gain. Contact remains the nominal 1m model;
distance-dependent projectile travel is not reconstructed by this export.

Jade has three build families: TB and Dodge use Mistwillow, while Dodge Mystic
uses Rain Whisper and tier-100 Mystic Damage armor affixes. Each has Fully Relayed
Min/Max variants and a non-relayed Full Max graduation preset. Display names follow
`[Fully Relayed|Full] [Min|Max] [TB|Dodge|Dodge Mystic]`. Existing preset IDs remain
unchanged to preserve saved selections; the former Short Fight IDs identify Dodge Mystic.
The three retained Dodge IDs are `jade-bp-min`, `jade-bp-max`, and `jade-full-bp`.

Tier-100 Fully Relayed Max Dodge and Max Dodge Mystic use eight Critical Rate and two Agility rolls
for BT18. Their Graduate presets use seven Critical Rate and three Agility rolls
at full roll value. BT19 shares tier-100 gear. Other Max configurations use three Agility
rolls. Max Dodge also uses Minimum Physical Attack on the fan and chestpiece at
both gear tiers. Rates use Simmering Fish Slices and the Precision bow/ring
setup. Dodge gear uses one Precision roll and reaches 100% effective precision.
Breaking Point T5 supplies the additional direct critical, not the weapon set.

The 30-second IV preset uses
the attacking dummy and Max Dodge for its benchmark fixture. The latest event-clock
export gives Colorful Phoenix and Emerald Barrier a 0.4-second dodge window,
and Soaring Spin a 0.5-second window (skill level 41+). Their
`attackResponse.successCastTime` replaces the total cast length on success
for responses branching at a fixed animation time. It takes precedence over
`successRecovery`, which measures the remaining time from the incoming hit.
For example, 兼山定勢 uses 0.466 s plus 1.833 s for the counter.

A response belongs to the selected action or sub-action. Evaluate its
`requirement` at that start and measure `starts` from there. The window
includes both endpoints once registered. A fixed event already processed at
the cast timestamp cannot be caught retroactively. Clip at the effective
cast or phase end unless `independent` preserves scheduled beats (Ripple)
or `durationFrom` supplies a separate clock. Active modifiers can append
an `attackResponseStart` for an additional dash. With `onSuccess: null`,
prevent incoming damage without awarding a response or displacing another
active response. See the [action audit](attack-response-audit.md).

`attackResponse.duration` caps the response window from cast start and clips it
at an earlier cast end. These offensive casts do not automatically wait for an
attack. A real overlapping incoming hit invokes the existing Perfect Dodge
success path, including Breaking Point's cooldown-gated T6 proc.

Jade's existing jade-three-rounds ID retains its saved-data identity and is
displayed as Grounded Dummy 30 Sec IV. Fixed Qi follows BT19 Fully Relayed Max Dodge Mystic
and breaks at 20.714 s. Forsaken Fame anchors battle time. After the last
Soaring Spin, Drunken Poet completes five hits before Deflect and a fresh
two-hit cast. Both Bursting Nine volleys land by 29.976 s.
Deflect cancels both Dragon’s Breath casts after two hits.
Fully Relayed Dodge Mystic builds use All Mystic damage rolls on the tier-100 helmet and chestpiece;
the affix is not available on their tier-96 gear.
Hybrid starts at 2.7 m. After the third Light Charged, Deflect and wait 70 ms
before Ghostly Step. Each of its five Spring Sorrow casts leads directly
into Spring Away. Forsaken Fame starts the clock after Flute and Deflect.

Flying starts at 2.65 m. Emerald Barrier misses before Flute and Deflect.
Forsaken Fame starts the clock. Two Spring Sorrow casts supply the first
Flower. Only the second Moon Shatter Spring has Windrider. Each Flower
precedes a full flight.

Calibrate all Jade presets at BT19 with Simmering Fish Slices, Fire-Poison
Divinecraft and Wraithstrike Script. Use Fully Relayed Max TB for Flying and Hybrid
and Fully Relayed Max Dodge for Grounded. Three Rounds uses Fully Relayed Max Dodge Mystic. Dust uses its default BT19
build and snapshot selections. Jade markers follow each crossing by 0.15 ms, with two exceptions.
Hybrid’s 29.99% crossings use 0.01 ms to reproduce automatic hit ordering. These fixtures determine the
fixed schedule without replacing the player's gear or consumables.

The rotation editor displays Blossoms followed by Endurance for Jade. Cast and
expanded-action cells read the corresponding worker resource states and ranges;
the display does not independently calculate consumption or regeneration.

`start: { step, action? }` chooses battle start; omitted action means cast start.
Composite action indexes use the same structural expansion as the simulator,
reserving the larger action count of each primary/fallback component pair,
including sequence alternatives. Layout times are authored estimates; live
requirements and timing modifiers still resolve in the event loop.
Only ordered or live-attached rows can be selected as a fight-start anchor; fixed-time
rows are not valid starts. Preserve attachment indexes and fight-start anchors when
editing/migrating data.
Generated waits and periodic rows are never authored rotation steps.
All editor event timestamps are shown and entered relative to battle start.
Authored fixed-time events already store that reference; generated target attacks
carry simulation-absolute times and must subtract the battle anchor for display.
Changing the anchor preserves authored battle-relative event offsets.

Without Battle End, the final ordered item determines cutoff, including its
same-time causal follow-ups. A trailing explicit Delay extends combat. With
Battle End, damage at its timestamp is excluded. Generated effects never extend
combat on their own; see [combat cutoff](rotation-event-loop.md#combat-cutoff).

Self HP events store absolute HP; the UI percentage is only an input boundary.
Take Damage is an independent timed event. A manually authored event with zero
damage still dispatches defensive responses and Take Damage effects even though
it removes no HP. Target HP depletes when the rotation supplies `targetHP` or the
selected target defines `maxHP`. A rotation override takes precedence.

`directDamageReduction` is an additive ratio on setup, innerway, or tracked
self-effect rules. It accepts a fixed ratio or a `segment` on
`currentHPPercentage`, resolved against pre-hit Self HP. Take Damage events
represent direct incoming attacks; the reduction applies before Insightful
Strike's probabilistic defense and before HP loss and take-damage triggers.
Light and Shadow Alike uses this field alongside `healingBonus` for Relentless
Combat. Its T4–T5 direct outgoing hits consume one Darkness and add one Light;
incoming hits consume one Light and add one Darkness. Each effect refreshes its
five-second duration, caps at five stacks, and uses `stackEffects` to enhance
its HP-dependent bonus. T6 gates off both triggers and replaces the base rules.

With Automatic Qi damage off, Qi events control depletion. New and updated presets must record
`0.9999`, `0.5999`, `0.3999`, `0.2999`, `0` in order. After recovery, repeat only the
crossings reached before Battle End, including the first indirect Qi loss.
All shipped presets use complete first ramps. Preset Qi checks use
`tests/helpers/changedPresets.ts` to select added or modified rotation files.
Run `npm test` for event coverage and `npm run validate:qi` for calibration.
Both use the working tree against HEAD by default. Set `QI_BASE` to include
committed changes. Simulator tests for Qi ordering run regardless of preset edits.
The `0` event applies Exhausted, and its expiry is
the only thing that refills the meter. The refill runs before damage triggered by
other effects expiring at the same time. An indirect hit at that boundary depletes
the refilled meter. The target is then immune to direct Qi damage
for four seconds (user-confirmed). Umbra records the first indirect hit during this window.
For presets based on proportional timing, the next ramp starts after both the Exhausted
duration and that immunity window. Presets preserve each ramp's depletion gaps
by shifting its thresholds four seconds later per preceding Exhausted window.
Shifted hit attachments become battle-relative timestamps; thresholds at or
beyond Battle End are omitted. A rotation may stop its last ramp early, but every
authored event must fall inside the fight. Move events use nonnegative whole-meter
distances, including zero meters. Initial distance is one meter.

The rotation editor groups target profiles under Dummy, Boss and Player. Legacy generic
targets retain their authored encounter behavior until a named type is selected.
The Dummy Auto Attack checkbox uses the existing practice attack pattern for
either type. Boss and Player have no automatic attacks. Player uses the same 0.5 m contact radius as the practice dummy.

The Sword Trial and Hero's Realm dummies use the Lv. 100 fixed BT18 Emberbearer
profiles. Sword Trial has 12,572,847.6 max HP and 800 Qi. Hero's Realm has
45,291,951 max HP and 1,200 Qi.

The named boss profiles represent these encounters.

| Mode         | Encounter       | Bosses                        |
| ------------ | --------------- | ----------------------------- |
| Sword Trial  | Rouge & Rite    | Rosy-Faced and Yelu Abuli     |
| Hero's Realm | Horizon's Chart | Wayfarer and Peng             |
| Skyward Bond | Abyss Floor 10  | Guo Xin and Moongazing Maiden |

The rotation editor uses the practice HP defaults in `data/boss.json`.
Override HP to match a specific encounter. Peng, Guo Xin and Moongazing
Maiden use authored Qi events.

With Qi calculation enabled for a profile, authored Qi and Exhausted
events have no combat effect. Hits deplete the live meter after settlement.
The hit that empties Qi applies the existing 10-second Exhausted effect.
Its expiration restores full Qi and starts four seconds of immunity to direct
Qi damage. Qi percentage requirements read the live pre-hit value.

The expected baseline records battle-relative crossings after each hit, including
its queue order for simultaneous hits. Monte Carlo simulations, comparison
variants and gear candidates replay those timings with fixed Qi. The first drop
below full uses 99.99% (Jadeware), reaching or passing 60% uses 59.99%
(Convergence requires strictly above 60%), and drops strictly below 40% and
30% use 39.99% and 29.99%. A hit crossing multiple bands goes straight to the
last one. Zero starts Exhausted. Its expiry restores full Qi, and the baseline
already accounts for direct immunity and indirect hits during recovery.
The original baseline retains exact Qi values for inspection.

### Fixed Qi thresholds for rotation evaluation

With Automatic Qi damage off, authored Qi events control depletion. Use these
ratios to preserve which effects apply to each hit when converting a simulated
rotation to fixed events. Earlier presets may use only a subset of the markers.

| Fixed Qi | Stored ratio | Affected mechanics                                            |
| -------- | ------------ | ------------------------------------------------------------- |
| 99.99%   | 0.9999       | Jadeware's below-full Qi condition                            |
| 59.99%   | 0.5999       | Convergence Script stops applying                             |
| 39.99%   | 0.3999       | Nameless Sword, Swallowcall, Wraithstrike and Voidrot Scripts |
| 29.99%   | 0.2999       | Thunderous Bloom T6, Inkwell Fan and Star Reacher T3          |
| 0%       | 0            | Exhausted and all Exhausted-dependent effects                 |

Evaluate the rotation with automatic Qi at the intended build, target, ping and
setup. Record each crossing **after** the hit that causes it, since that hit
uses pre-hit Qi. Prefer an after-action attachment. For an independent tick or
proc, place the timed event after settlement and before the next affected hit.
Compare the fixed and automatic conditions on subsequent hits. Omit thresholds
the target never reaches before Battle End.

Exhausted expiry refills Qi. The target then has four seconds of immunity to
direct Qi damage. Indirect damage can cross a threshold during that interval.
Start the next sequence at the first actual loss of Qi.

Damage actions may supply `qi` with `rate`, optional `additionalDamage`
(a uniform amount or a `player`/`other`/`boss` map), and optional `hitWeight`.
Use `qi: false` for explicitly ineligible actions. Hits without matched Qi
metadata use rate 1 and zero Additional Qi Damage. Resolve a hit through its
calcpoint to the numerical skill selected by the applicable variant and layer.
Use `SKILL_GP_RATE` as the rate. The calcpoint's `gp_damage_pct` weights only the
additional Qi term.

| Action                                                                          |      Qi rate | Source                                                                                    |
| ------------------------------------------------------------------------------- | -----------: | ----------------------------------------------------------------------------------------- |
| Umbra Bleeding and Blood Burst                                                  |          0.2 | Calcpoints 2038001–2038006 select numerical skills 20380 and 20381.                       |
| Qingyi's Poison, Weeping Blood, and Piercing Damage                             |          0.6 | Numerical skills 20371–20374.                                                             |
| Divinecraft Fire burn                                                           |          0.6 | Level-five numerical skill 57002105, calcpoint 5700200105.                                |
| Dragon's Breath Combustion and Smolder ticks                                    |          0.6 | Current Global Normal calcpoints 230003211 and 230003212 select 2300033.                  |
| Skystrike Falcon's Pursuit and Dragonquench – Inebriate                         | 0.4 and 0.65 | Numerical skills 20902814 and 20902206–20902209.                                          |
| Celestial Mandate, Light Attack Falcon, Snaring Lash Falcon, and Vile Condemned | 0.4 and 0.65 | December 11 Global Normal numerical skills 20901102, 2090110911, and 209011092–209011094. |
| Heng Blade and Mo Blade Anxi Soldier                                            |          0.3 | Numerical skills 102552101–102552105.                                                     |
| Bolt Poised Thrust and Moonlit Expanse Tidesurge                                |  0.4 and 0.6 | Numerical skills 20204203/20204204 and 2038023.                                           |

The December 11 Global Normal `wwm-qi-damage-rules.json` also supplies
conditional rules for the modeled practice targets:

- Bleed Detonation checks Soul-Shaken at the hit. Regular Bleeding gets a
  triple attacker Qi coefficient and +0.4 to the skill Qi rate. Blood Burst
  gets +0.3 to the skill Qi rate.
- Heavenwill and Skygrasp together add 0.625 to Celestial Mandate and the
  modeled Light Attack and Snaring Lash Falcons. Sky Gripped's +30% correction
  follows the source hit tag, which also covers eligible Rodent and Skystrike Falcon hits.
- Rodent Hunt records 18% of eligible Rodent Qi. Bone Corrosion uses the
  outside-Equip-PvP Light Attack correction of 10%; Riptide adds its own 10%
  for Varied Combos against Bone Corrosion.
- Soulbreak records 3% of eligible direct-hit Qi, or 7.2% at Towline Sweep T6.
  Drunkslay records 12% from the mapped Skystrike hits. Wildstride boosts
  eligible recorded Qi by 20% at settlement.

Skystrike's permanent Qi passive represents Global Normal owner buff 200261.
The simulator assumes the owner is active when Skystrike is equipped. Its
initial grant in live Sword Trial remains unverified. Passives 2002615 and
2002617 add 53.8% outgoing Qi correction against non-player targets to
Dragonquench – Inebriate (native tag 1126) and Falcon's Pursuit (tag 1123).
Passive 2002616 adds
0.625 to Falcon's base Qi rate when Riven Twinblades is also equipped. This
model uses Global Normal outside Equip PvP and reuses the existing simulator
applications and lifetimes for modeled marks.

Level-five Divinecraft Poison ticks use rate 1 and an Additional Qi Damage
input of 1 at hit weight 1, from numerical skill 57002305 and calcpoint 5700200115. The additional term receives the same applicable Qi correction
as the HP-derived term.

Preset `martialArts` controls eligibility. Presets remain immutable; editor
changes and imports produce custom records. Skill overrides replace records in
the worker's resolved maps and must participate in calculation fingerprints.
Use existing import/migration code rather than restating export schemas here.

## Data previews

`data/preview/<id>/` mirrors the folders under `data/` and supplies alternate
versions of records, selected from Settings. A preview file holds whole records
under the same ids the shipped file uses, so a previewed record reads exactly as it
would in `data/` and an omitted field is genuinely absent rather than inherited. The
one exception is an Inner Way file, which supplies individual `<Id>T<n>` tiers so a
version that changed one tier does not restate the whole definition and its
`bySoloLevel` tables.

A preview may introduce records the shipped data does not define, which is how a
version adds a sub-action beside the record it replaces; it may not introduce a new
Inner Way, because the selectors enumerate the shipped set. Name a new sub-action
for what it is, keep `SubAction` or `Triggered` so it stays out of the castable
list, and repeat the parent's damage-identity tags so attunement and set matching
resolve on the component that deals the hit.

A preview is layered under the user's own skill overrides, so it sets the baseline
they edit against rather than competing with them. Resolved preview records are
part of the worker bundle, so a previewed coefficient, duration, or tier reaches
every result and invalidates the caches computed without it.

## WIP and evidence gaps

An empty record is preferable to invented mechanics. Treat tests using synthetic
hits as verification of rules, not evidence that a real skill's timing is known.
The talent and weapon-set audits hold their detailed deferred cases; the list
below keeps cross-cutting blockers and outstanding skill evidence.

### Model limitations

- Endurance is a tracked resource seeded from
  `maxEndurance`, so `endurancePercentage` and `enduranceLost` both resolve, but
  no authored skill spends Endurance yet. Those effects therefore read zero:
  Battle Anthem T6, and every Wildfire Spark tier. Wildfire Spark T3 additionally
  needs a dedicated cumulative accumulator, which is not a general parameter.
- Wind attack HP drain/leech remains unmodeled. Insightful Strike uses its
  Concentration tracker for damage-based HP recovery. Song of Tang HP drain is
  intentionally ignored by user instruction.
- Blade Momentum and Battle Will retain confirmed starting values but no
  generation, spending, or caps. Do not treat their current fixed state as a
  completed resource model.
- Enemy-healing reduction, movement slow, control immunity,
  breath-hold, and some talent-specific dodge-window changes remain unsupported.
  Existing incoming-attack response windows do not resolve all those mechanics.
- Draught's authored rotation now includes Eonpour's Inebriate damage bonuses
  and exhausted-boss proc, plus Skyspeak's Deepdaze duration, conditional Binge exit drain and
  Drunkslay replay. Light-attack Binge generation, held drinking, sober-up drain,
  and the other Riven attack routes remain outside this initial rotation's
  coverage. Volutefit still provides stat tiers only. Mistwing is fully wired
  and is offered on Draught and Wind.
- Yaksha Rush's defense-break rewards are unresolved: breaking the target's
  defense is not a modeled timeline state, so its extra damage, 10 Qi damage, and
  Tenacity grant have no representation. Do not attach them to the base hits.

### Timing and source validation

The 2026-10-21 16:50 export supplies normal-route hit clocks for Fleeting Trace,
All Under Justice, Wicked Defiance, and Storm Roar. Fleeting Trace retains its
authored cast-end buffs and cast duration because its route has no interrupt
clock. Wicked Defiance's Heaven's Will gain follows its second hit. Storm Roar's
Drumbeat applies at the attack marker even if the target center is outside
the 8 m area. Might starts at 10 m and approaches during Flute.
Floating Grace uses the cast-timeline healing request
at one second for both healing and its associated buff; its animation interrupt
is the next-cast boundary. Thunder Shock imports its ordinary interrupt without
inventing missing hit clocks or changing the one-hit cancel. Animation-relative
clocks remain provisional. Alternate routes, collider markers that do not identify
projectile contact, and documented charge/request clocks are not interchangeable.

The solo and team Deluge WTS presets wait 0.05 seconds after each Floating Grace
to preserve their downstream cast schedule after its ordinary interrupt changed
from 1.15 to 1.10 seconds. The healing request remains at one second. This explicit
rotation delay preserves Qi Blade and Solid Foundation proc alignment without
overriding the shared skill timing.

- User-confirmed Deflect timing is 0.3s for all weapons, except Heng Blade at
  0.25s. Both ordinary and successful variants resolve this from `currentWeapon`;
  unknown weapons use the 0.3s fallback.
- Might still has provisional cast-end multi-hit timings outside its measured
  routes. Its available path status is not proof that every timing is verified.
- Addled Mind's supplied outside-PvP Level 100 timing is unverified in play.
  Its uniform Flamelash shift places the third hit at 0.328 seconds versus
  0.329 in the supplied active table; do not silently mix timing models.
- Bursting Nine's Single-Target versus Area classification remains unconfirmed.
- Coiled Dragon still needs skill/application wiring; existing Bone Corrosion
  Qi bonuses do not affect calculated HP damage.
- Rodent's raw-distance unit mapping needs verification. Preserve the confirmed
  PvE route while investigating it.

### Silkbind Jade starter work

Jade remains `wip`. Its 60-second dummy preset uses the accepted timings
below, the starter builds, and Mystic/charged Fan light attacks as fillers. The
opener uses Flute of the Tides Cancel before Fan Q; battle still starts on the
first Umbrella Q impact. Jade's timeline displays Blossoms in place of Endurance.
The target breaks at the third Unfading Flower activation. The dedicated Inner Ways and
Blossom income, drain, and exhausted-target refunds are implemented. Combat ends
exactly 60 seconds after the opening Umbrella Q impact. The preset fits seven
Unfading Flower activations, with the target breaking at the third.
The opener retains Spring Sorrow twice, Heavy, and Colorful Phoenix to establish
Mistwillow. Later rounds refill with Spring Sorrow, Heavy, and full Colorful
Phoenix because charges recover sequentially. Both routes activate
Unfading Flower immediately at 100 Blossoms, with only normal ping between casts.
No maintenance cast or filler intervenes at the cap. Fan Q refreshes use its
spare charge during Unfading Flower, before Jadebreak expires; the preset has no
Jadebreak gaps or Fan Q charge waits. Refilling starts after the current action
completes and Flower ends.
Lingering Bone is maintained by projectile refreshes as well as Fan charged
light. All Unfading Flower activations start with Jadebreak and Combo.
The preset retains its original
`jade-three-rounds` ID to preserve saved selections.

The filler sequence uses three Flute cancels. The first Bursting Nine uses one
seven-hit volley; the second uses two. Smolder one-hit and Poet five-hit cancel
require Deflect or Fan Q immediately afterward in the authored preset. Smolder
can lead directly into Fan Q to avoid a separate Deflect. Fan heavy pursuit
is another user-confirmed cancel follow-up; its modeled route clocks are described
below. Emerald Barrier applies Jadebreak at
0.167s and Windrider at 1.02s. Its cancel variant ends at 0.167s, retains
the hit at 0.15006s, and does not grant Windrider. Both variants share their
charge pool and breakdown category. The cancel variant requires Fan heavy
pursuit next. The optimizer compares this pair with full Fan Q and with
Deflect after the supported Mystic cancels.

Inkwash and Dear Sword were also compared using the October 30 nominal
first-cast timelines from the new-mystic-timings export. Inkwash uses the
ordinary two-stage route through its 4.096742424242423s movement gate. Dear
Sword uses the four-stage solo route through 8.002653846153846s, omitting
markers after each earliest transition. Even with a generous 2.4 multiplier
on all final-stage Dear Sword hits (NPC enhancement and Sword Essence),
neither displaced the selected fillers in the tested sequences. These
comparison candidates are not registered runtime skills; contact/startup
uncertainty remains as described by the export.

The preset uses Unfading Flower [Cancel] followed by Deflect for each activation.
Cancel ends at mode application (0.6s); Deflect adds 0.3s, saving 0.193s
against the normal 1.093s release without removing the hit or ongoing mode.
Both activation variants share the Unfading Flower Heavy Attack breakdown category. Follow-up projectiles retain their Unfading Flower name without a category wrapper. The activation hit has no FrequentProjectile tag and does not receive the Frequent Projectile attunement.
Unfading Flower mode blocks ordered Umbrella-tagged skills through the shared
automatic readiness wait. Resource depletion removes the mode immediately;
the delayed Blossom return does not restore it. Triggered projectiles remain
active during the wait, and manual refill delays are unnecessary.

Each Unfading Flower volley refreshes an existing Lingering Bone mark to
five seconds remaining, as confirmed by the user. It does not apply a missing
mark or add five seconds to its remaining duration. Its filler candidates were compared through
the production timeline and damage pipeline: the selected sequence uses Flute
Cancel, Leaping Toad/Deflect, Bursting Nine, Soaring Spin, Smolder, and Drunken
Poet. Yaksha Rush was also considered but was not selected. This is a constrained
sequence search, not a claim of a global optimum.

Jade uses the December 14 Global geometry archive (a88da978). Forward
travel samples the female binding's root Z relative to clip entry at its
playback rate, clipped to the selected interrupt. The 1 m stop for untracked
approaches is a modeling assumption. The export does not establish the live
minimum separation, blending or exact contact with the dummy.

| Action           | Clip and timing                                            | Unobstructed travel                                                                                        |
| ---------------- | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Emerald Barrier  | 17361 then 17364 at 1.2×, second section starts at 0.8333s | Retreat 0.11 m at Jadebreak cancel or 4.20 m by Windrider                                                  |
| Spring Sorrow    | 18093 at 1.2× or 18104 at 1.56× with Barrage               | Approach 1.59 m by impact, recover at 1.00 m net                                                           |
| Vernal Heavy     | 95628 at 1.25×                                             | Approach 1.29 m                                                                                            |
| Colorful Phoenix | 45323 from normalized time 0.086481                        | Approach 1.81, 3.20, 3.65 or 4.06 m at the one-hit, two-hit, 35-Blossom or full boundary                   |
| Unfading Flower  | 45406 at 1.3×                                              | Approach 1.60 m at mode cancel or 2.19 m on full release. The resource wait and projectiles add no travel. |

Umbrella melee contact uses the female HP_slot_a_R finite cylinders
projected along the attack axis with a 0.5 m dummy. The Heavy sweep ends
at 0.2121s and reaches about 3.325 m including forward travel.
Its five Blossoms follow the hit. UF's C1 socket swings forward. Its
sampled dummy reach grows from 3.02 m at activation to about 3.159 m by
the 0.6s mode cancel. Contact is independent of mode activation. Phoenix
samples the moving cylinders for its three damage markers. The four-Blossom grants on contact share these gates.
Graph 12's seven independent area checks use a 3 m radius centered 0.5 m
forward and test the target center. These estimates omit vertical separation,
exact end-cap behavior and motion blending.

Pursuit uses the target-relative controller in action 20302105. Graphs 5
and 10 select a 1.5 m offset below 15 m. Model the approach over the
0.097s ordinary or 0.088s Windrider startup. Graphs 8 and 12 reissue
that offset for a selected target without the startup range branch.
For longer approaches the model interpolates to it by first impact.
These are controller destinations and estimated interpolation times.
Lingering Bone or Airborne enables the editor choice. As with other
combo warnings, existing invalid casts still simulate for inspection.

Moon Shatter Spring uses the October 30 13:05 event-clock-migration export's
current action 20302105, including its recovered startup and landing phases.
The ordinary three-hit route reaches its interruption boundary at 1.557s;
Windrider selects the five-hit route and its 2.433s boundary. These are nominal
earliest interruption times, not animation-end times. The old numerical-owner
20302103 action is not a separate cast or an extra hit sequence. The shared
six-second cooldown begins at cast start, and pursuit requires LB or Airborne.
Windrider selects the route at cast start and is not consumed by the cast.
NPC hit coefficients already include the current Global 2.4 weights described
under Global 2.4 source boundaries; do not apply the former 45% bonus again.
Each hit grants Startling Spring (export buff 200177), up to five stacks for
15 seconds. Each stack adds 4% charged-skill damage and Endurance cost, scoped
to Charged-tagged skills rather than all damage. Enhanced pursuit uses the
export's distinct second-hit timing against Airborne targets.
The route is selected once: Windrider expiring during an enhanced cast must not
append the ordinary route. Internal dispatch and attack components ignore
additional ping; the ordered pursuit pays input latency once. The current
Grounded preset uses ten five-hit Windrider pursuits. Each Flower
activation retains its immediate Deflect. Walk toward 1 m for 92 ms after Soaring Spin to land Emerald Barrier before the next pursuit. The final pursuit lands all
five hits during the second exhaustion window.

Hybrid lands six enhanced Pursuits. The first break occurs during Flower three at 24.057 s.
All five Flowers start with Jadebreak
and cancel into Deflect.

Peak's Springless Silence uses the October 30 13:23 export's resolved action 20302101. The full variant uses its 1.1133333333333333s interruption boundary;
Cancel ends at the 0.557581475s main contact/Windrider application and must be
followed immediately by Moon Shatter Spring. Both share the same category and
12-second cooldown. Its separate 0.35s preliminary hit contributes 0.5% of base
damage only when distance is strictly below 2.5m and the target lacks Airborne.
The main hit contributes the other 99.5%. Existing LB or Airborne enables the
three-second Windrider grant; an unmarked target receives LB but no guaranteed
Windrider from that same contact. The contact also refreshes SR through its
shared grant cooldown. Travel and range affect contact. Hit reactions,
Thunder Enlightenment - Jade
and Gourd Toss variants are outside this implementation.

Refreshing an existing Lingering Bone with an Unfading Flower projectile also
triggers Star Reacher, sharing the one-second `StarReacherGrant` cooldown with
Fan charged light. An unmarked projectile grants neither Lingering Bone nor
Star Reacher. The grant resolves the ordinary or exhausted/low-Qi bonus from
the live target state, so Flower can refresh it throughout the spending phase.

Fan Q has two sequentially recovering 15-second charges. Its spare charge
allows Jadebreak to be refreshed before its 15-second duration expires.
Umbrella Q has one base charge, two at Blossom Barrage T0–T5, and three at T6.
Charges recover one at a time. Its five-second Combo hit refund advances the
recharge queue: if the current charge has less than five seconds left, the
unused reduction advances the next spent charge (`cooldownReductionCarries`).
Unused reduction cannot be banked for a future cast.
These charge capacities are user-confirmed; the raw
15-second cooldown alone does not describe skill availability.

The manual Blossoms event uses the same signed resource-change semantics as
Hellfire: positive amounts add, negative amounts subtract, and the resource
stays between zero and its cap. It supports timed and before-hit attachments,
including prepull timestamps. The resource and Jade preset start at zero.
The first Umbrella Q grants 20 and the second grants 45 against Combo.
Heavy adds 5; one Colorful Phoenix fills the remaining Blossoms.

The October 28 08:11 export replaces Colorful Phoenix's candidate hit route
with `colorfulPhoenixCollisions` and an empty `routes` array. The female clip's
C2 window opens at 0.3251136346310377s; the first C1 window opens at
0.4441558117121458s. Each channel has a 0.3s same-target hit interval. The four
C1 windows therefore allow at most two hits on one target, and C2 allows one:
three hits total is an upper bound, not five guaranteed hits. Each landed hit
grants four Blossoms. Both C1 (`2060110101`) and C2 (`2060110102`) use a 0.33
multiplier of skill `20601101`'s damage baseline, confirmed by the normal
`hitCoefficients` export and the user. Exported per-hit coefficient curves
already include that multiplier; do not multiply those curves by 0.33 again.
The user confirmed the simulation's cast-relative schedule:
C2 at 0.3251s, first C1 at 0.4442s, and second C1 at 0.7442s. Use these exact
accepted values, with the second C1 respecting the 0.3s same-target interval,
rather than treating each exported window opening as a separate hit.

Colorful Phoenix uses explicit one-, two-, three-hit, and refill-threshold flat attacks, with
no resource-based cancellation or component subactions. Their cast times are
0.3251, 0.53, and 0.7442 seconds. The two-hit route retains the accepted
0.53-second preset cancellation, including the target-check grant at that time.
The selector offers the authored one-hit, two-hit, and 35-Blossom cutoffs
alongside Full cast. `showOnlyAuthoredInterrupts` hides the automatically
generated choices while preserving previously saved times.
Seven independent four-Blossom target-check grants occur at 0.03, 0.13,
0.23, 0.33, 0.43, 0.53, and 0.63 seconds. These are resource events, not
damage hits. Each route includes only events through its cast end, earning
16, 32, or 40 Blossoms before the cap. Reaching 100 does not cancel hits.
The Jade preset uses colorfulphoenix2. The full three-hit variant uses
ColorfulPhoenix; saved colorfulphoenix3 selections migrate to that ID.

The user accepted the following timings from
`local/datamine/2026-10-28_06-39-41-598_+0000-OjDtw0/wwm-skills-normal-all.json`:

- Forsaken Fame (Fan charged light) is final despite its exported provisional
  label: ordinary attack at 1.19s and interrupt at 1.63s from cast start;
  with buff `10230141`, attack at 1.00s and interrupt at 1.44s.
- Spring Sorrow (Umbrella Q) uses its projectile request time as impact time:
  0.7779487179487179s with Blossom Barrage, or 1.0066666666666666s without it,
  from cast start. No additional projectile travel delay is modeled.
- Normal Unfading Flower (`20601103`, buff `200112`) applies its mode at 0.6s
  and uses projectile callbacks as impacts: first at 1.15s from cast start,
  then every 0.5s while active. No additional projectile travel delay is modeled.

These are accepted implementation inputs. Do not substitute animation recovery
boundaries for projectile impacts.

`jade-fully-relayed-min` and `jade-fully-relayed-max` copy Strength's Pure Fully
Relayed Min/Max layouts at tiers 96 and 100, change the weapons to Vernal
Umbrella/Inkwell Fan, replace Art of Heng with Art of Umbrella, and convert native
Stonesplit rolls to Silkbind. They select Blossom Barrage, Morale Chant, Star
Reacher, and Thunderous Bloom at T6, Mistwillow four-piece, and the Silkbind
arsenal. With Clay Oven Flatbread and the normal breakthrough 17/18 targets,
Min reaches 80% effective crit at both tiers; Max reaches 80% at tier 96 and
79.7524% at tier 100. These are starter equipment layouts, not DPS-optimized
builds.

Jade defaults to `jade-fully-relayed-max`. Its graduation reference,
`jade-graduate`, retains that Max layout and setup with non-relayed maximum
affix rolls at both gear tiers. Existing saved build selections remain unchanged.

Mistwillow four-piece is implemented using existing ordered damage triggers.
Heavy hits grant Graceful Willow, boosting Light/Ballistic Physical and Silkbind
damage by 10%; Light/Ballistic hits grant Dense Smoke for Heavy attacks. When
both bonuses are earned they convert to one Mistwillow effect covering both
categories, without adding the two bonuses together. Matching hits refresh the
15-second effect at most once every two seconds. The hit that earns a bonus
does not retroactively receive it. Source: normal item set 25, buffs 120009,
120010, 120016 and passives 120008/120014/120015 in the October 28 01:03 export.
The set's two-second refresh rule supersedes the older five-second component
tooltip text; native `W_ATK_SCALE`/`PRO_ATK_C_SCALE` fields supply the Physical
and Silkbind damage pools.

The requested rotation begins Fan Q / Umbrella Q (combat starts on its hit) /
Umbrella Q / Umbrella Heavy + Light VC until 100 Blossoms / Unfading Flower /
Fan charged light. Subsequent rounds begin Umbrella Q, refill to 100 with Q or
Heavy + Light VC, then activate Unfading Flower. Fillers are Fan charged light,
Fan Special + five-hit pursuit, or Mystics. Umbrella attacks must not be cast
during Unfading Flower. Maintain Jadebreak, Combo and Lingering Bone. Use the BT19 Qi calibration below.

Confirmed resource data is in `blossoms` on the October 28 01:03 skill export,
with supporting analysis in `where-datas-mine-internal/reports/jade-blossoms.md`.
Resource 30 starts at zero, caps at 100, and ordinarily recovers 0.3/s in combat.
Light stages grant 4/3/5; Heavy stages 5/3/6/6; Dash and switch attack 4;
Colorful Phoenix 4 per hit plus up to seven independent 4-point target-check grants; Apricot Heaven 4 per hit; Bamboo Breeze 3 per hit;
Cloud Reverie 6 per hit; Spring Away 3.4 per projectile hit; Spring Sorrow 20
per successful attack result, plus Blossom Barrage's conditional 25 once per cast.
These are authored hit/branch grants, not guaranteed per-button totals.

Unfading Flower currently uses the user-requested temporary rollback to the
155-hit BP model: it requires 50 Blossoms, suppresses passive regeneration,
charges each grounded projectile 5 Blossoms, and uses continuous 25 Blossoms/s
consumption against Airborne targets. Grounded mode has no continuous base drain.
Qualifying exhaustion hits independently refund 3 Blossoms. Depletion removes
the mode and schedules the separate 15-Blossom return after 0.2s.

Volleys begin at +0.55s and repeat every 0.5s. Grounded Lingering Bone adds a
second shot at +0.15s; Airborne takes precedence and adds shots at +0.10s and
+0.20s. Each shot requires the live mode and positive Blossoms. The shot that
empties the meter still hits, but its refund cannot revive the mode. Heavy Attack
damage remains separate from UF projectile counts.

This is a restored comparison baseline, not the source-backed resource model.
The enhanced-drain audit establishes 10/s base drain plus 5/7.5 per enhanced
volley; the terminal-volley audit establishes that admitted delayed shots survive
ordinary mode removal. The intermediate corrected-drain implementation yielded
147 BP hits; allowing terminal volleys to finish yielded 152 in a diagnostic.
Both differ from the video's 155 and need further timeline investigation. The
user requested restoring the earlier implementation before reviewing Grounded
1 Min. See doc/jade-uf-volley-drain-results.md for the historical experiment.

### Bellstrike Splendor

CN and the Global CN 2026-12-11 preview share Dummy 1 Min 87 Waves under the original preset ID.
Calibrate at CN BT26 with Fully Relayed, Swallow’s Agility, Simmering Fish Slices, Fire-Poison and Voidrot.
Start at 18.21 m and cast Drifting Lanterns immediately after Qiankun’s Lock. Wait 0.76 seconds after
the Flute cancel so the first Vagrant Sword hit benefits from Flute and the 40% Qi crossing attaches
to a sword hit before the Lantern volley. The two breaks land at 16.062609 and 49.435 seconds.
Record the indirect hits after recovery at 26.10315 and 59.86215 seconds, 0.15 ms after settlement.

Cancel the tenth Vagrant Sword into Ghostly Steps. Let the next Qiankun’s Lock hit during Exhausted
to trigger Sword Morph T6 and an extra instant release. Both Lantern volleys land five shots.
Cancel the sixteenth release into Serene Breeze while Qiankun’s Lock is on cooldown.
Cancel the last of 29 releases into Bursting Nine at 1 m. All seven hits land at 59.954109 seconds.

The default Splendor preset `Dummy 1 Min 84 Waves` uses 40 ms and the ID `dummy-1-min-84-waves`.
Saved 81-wave and retired 25 ms selections map to this preset. Select Swallow’s Agility,
Simmering Fish Slices, Fire-Poison Divinecraft and Voidrot Script to match the
DPS fixtures. The preset does not replace the player's saved setup.

Start 12 m from the Sword Trial dummy. Qiankun's Lock closes to 10.64 m
before combat. Wait 1.53 seconds and retreat toward 16.5 m during Flute of the Tides.
Cancel with Deflect and finish the retreat during a 0.79 s wait. The first
Vagrant Sword hit starts the 60-second clock. Seventeen waves land from
at least 9 m with Flute active. The first Sword Q launches at 15.175 m.
Count the 28 tier-2 Vagrant Sword casts from the opener.

- Cancel wave three of casts 1, 7 and 13 into Daunting Strike. After casts
  19 and 24, retreat toward 15.5 m for 0.161 seconds before Daunting Strike.
  At each projectile request, go directly into the instant Vagrant Sword.
- After cast 6, cancel wave three into Ghostly Step.
- After casts 4, 10, 16 and 27, use Spear Q and immediately Deflect.
- After cast 21, cancel wave three into Flute while retreating toward 12 m.
  Use Deflect and retreat for another 0.68 seconds. Cancel Spear Q with Deflect.
- Let cast 28 finish. Its last wave scores at 59.646 s.

The preset uses fixed Qi at 99.99%, 59.99%, 39.99%, 29.99% and 0% for two
cycles calibrated with automatic Qi on BT19 Fully Relayed using the setup
above. Direct wave crossings attach to the hit so simultaneous Moon Burst
damage sees the updated Qi. The breaks occur at 14.369 s and 48.266 s.
After the second recovery the dummy crosses 99.99% again at 58.839 s.

Both Ghostly Step variants' 30-second Mystery buffs reduce all Endurance costs
by 10%. This combines additively with Endless Gale's general 20% reduction:
the shared general factor is 0.7. Mountain's Might's charge-only 10% reduction
remains in the separate charge category, giving a combined 0.63 charge factor.
At T6, a full ordinary charge therefore spends 15.12 Endurance with both buffs,
and Sword Morph's separate release costs 14. Qi Surge's base 1 cost becomes
0.63. Existing charge-start snapshots and release-time cost evaluation apply.
The Fully Relayed preset equips Sword Morph, Mountain's Might, Battle Anthem, and Moonlit Expanse at T6, Jadeware, and Affinity bow/ring. Its fixed core is 12 max Physical, 8 Momentum, 2 All Martial Arts, 1 Art of Sword, and 2 vs Boss rolls. Comparing all legal Power/Affinity fills and offensive armor bases gives 6 Affinity and 9 Power rolls; optimization rebuilds the live timeline for each candidate.

Only the skills the Inner Ways reference are authored, at the user's direction:

| Skill                                    | ID        | Scope                                                         |
| ---------------------------------------- | --------- | ------------------------------------------------------------- |
| `QiankunsLock`                           | 20102101  | Nameless Spear Martial Art Skill; applies Endless Gale        |
| `QiankunsLockCancel`                     | 20102101  | Zero-time cancel; applies Endless Gale without damage         |
| `VagrantSword2`                          | 202011021 | Nameless Sword charge tier 2; three phases, two shot variants |
| `VagrantSwordShootSingle` / `ShootThree` | —         | The two charge-tier-2 release variants                        |
| `DauntingStrike`                         | 20201101  | Flying-sword request at 0.295s; 20% of source damage          |

The remaining Sword and Spear actions, including charge tier 1, are deliberately
absent. The proposed rotation does not require them; author additional actions
only when a rotation needs them.

Spear Q and Sword Q each have a 12-second skill cooldown. Spear Q and its
cancel share `QiankunsLock` readiness; Sword Q has its own cooldown. Early
rotation casts wait automatically without storing explicit Delay steps.

### Vagrant Sword charge tiers

The Nameless Sword range checks use the calculator's aligned stationary
target and female movement tracks. They test reach at each authored launch
marker. The timeline still scores eligible sword hits at the request marker.
The client data does not establish live collision ticks, server settlement
or same-update break ordering. A range check alone cannot determine those.

Global 27bf9ab8 actions 20201006 and 20201116 launch 18 m tier-2 waves.
The Scene Root cylinder has radius 0.5 m and local Z +0.3 m. The single
launch offset is zero, while the enhanced launcher starts at Z −1 m.
Before target padding the resulting open intervals are (−0.2, 18.8) and
(−1.2, 17.8) m. Check each wave and its corresponding Sword Slash Damage
Boost together. A later wave can connect after an earlier one misses.

Forward travel belongs to the release. Pre-charge and hold add no travel.
The exported `AL.skill.jian` animation paths for `skill_20201102_4`
(single wave) and `skill_20201102_5` (three waves) include the playback
rate, clip offset and forward scale in the release-relative samples.
The single wave advances 0.534 m by the projectile request and 1.405 m
on a full release. Three waves advance 1.325 m by the third request and
1.382 m on a full release. Energy Surge uses the same three-wave release.
Interrupts truncate the path. The 1 m stop is a calculator assumption
because the animation export does not establish minimum separation.

Vagrant Sword (both release variants) and Shadow Step carry `SwordEnergy`. Each
damage hit applies Sword Slash Damage Boost (劍氣增傷) after that hit: one stack,
up to three, with a shared eight-second duration refreshed on every hit. The
debuff adds 10% damage bonus per stack only to `SwordEnergy` skills; the applying
hit uses the previous stack count. This mechanic is independent of Inner Way tier.

Vagrant Sword ignores ping on its parent and every sub-action: pre-charge,
charging, and both release variants. Input latency adds no delay to the cast
or any phase or hit, including the charge skipped by Energy Surge.

The export describes charge tier 2 (`202011021`) as two mutually exclusive
"Full charge" routes, and `normalDescriptions.terms` supplies each wave's
multiplier against the tier-2 baseline of `3.2664` / `904` / `493`:

| Route         | Waves | Multipliers           | Markers (attack animation) |
| ------------- | ----- | --------------------- | -------------------------- |
| `single wave` | 1     | `1`                   | `0.2023076923076923`       |
| `three waves` | 3     | `0.4`, `0.48`, `0.56` | `0.101`, `0.267`, `0.755`  |

The waves **replace** each other rather than stacking, so the release selects
one route. Both variants repeat the parent's `Charged` and `Heavy` tags so
attunement matching resolves on the component that deals the hit.
The editor offers all three wave markers as interrupts. When the single-wave
release is active, each of these choices resolves to its only hit. The cast-time
label includes the charge phases that actually ran.

The cast is three sub-actions that the timing and the Endurance rates both fall
out of: a 0.2s pre-charge with no Endurance setting, a 1.2s charging phase, and
a 0.85s shooting phase, totalling the 2.25s cast. The shooting sub-action is
itself a `value`/`fallback` choice between the two release variants, so there is
no wrapper between the cast and its phases. Sword Morph T0 with the Qi shield
active picks the three-wave variant. T1 also permits this route out of combat,
using a negated `battleStarted` requirement; the release is selected before its
first hit opens battle and retains all three waves. Both routes pay the extra
20 Endurance at release. Shadow Step spends 20 Endurance at cast start, keeps
the user-confirmed 0.287s hit, and applies the five-second `SwordMorphWindow`
on that hit with T1. Hit 1 preserves the previous 0.287s cancel. Full cast
uses the 0.737s ordinary interrupt boundary of source skill `20201110`.
The source animation ends at 2.157s. Shadow Step carries `Special` and
`SwordEnergy` and uses the level-100 damage terms from that same source skill.
T1 or T4 permits the three-wave route while this hidden, one-stack window is
active. At T4, each three-wave release applies or refreshes it at release start
for five seconds; a single-wave release cannot refresh it.
Otherwise the single wave runs. Only the
three-wave variant carries `SwordEnergy`, which is the skill tag the Nameless
Sword talents match on, so the single wave must not carry it. Charge tier 1
is not authored.

### Endurance rates

Endurance regenerates at 10/s from `system.json.resourceRegeneration`. A skill
may hold rates for the span of its own cast:

```json
"endurance": { "regeneration": 0.001, "consumption": 20 }
```

Permanent setup effects may declare `resourceRegenerationBonus` with `resource`,
`belowRatio`, and `bonus`. Nameless Spear's rank-13 talent uses Endurance, `0.3`,
and `0.2`: natural regeneration is 20% faster strictly below 30% of the current
maximum. This multiplies the active natural rate, including a cast's regeneration
override, but never direct `addResource` restores such as Spear Q, Mountain's Might,
Battle Anthem, or Energy Surge. Suppressed regeneration remains zero. The rate
integrator splits at threshold crossings in either direction, alongside the existing
cast and suppression boundaries; the bonus does not multiply consumption rates.

There are no authored start or end times. A skill's rates cover exactly its
cast, and a composite carries none itself: each sub-action owns the phase it
covers, so a charge's timings and its Endurance follow from the same structure. A
`value`/`fallback` variant carries its own rates, so whichever release variant is
selected holds the shooting phase's regeneration.

Consumption-rate modifiers are snapshotted at the owning phase's start, not the
composite parent's start. Vagrant Sword's 0.2-second pre-charge remains free;
the following charging phase fixes its drain rate for all 1.2 seconds even if
Endless Gale expires or is gained midway. Direct `consumeResource` actions stay
live: Sword Morph evaluates its extra 20-Endurance cost when the release starts.

Energy Surge (Qi Surge) skips both Vagrant Sword's pre-charge and charging
phases. Its buff's parent `skillStart` trigger pays 1 base Endurance before the
0.85-second release, using the normal charged-cost modifiers. Sword Morph still
pays its separate 20 base Endurance. The trigger sets `creditResourceSpend: false` on
its `consumeResource` action: this drains the meter and suppresses natural
regeneration normally, but excludes the cast cost from `baseResourceConsumption`
and therefore from resource-spend damage bonuses. The default is to credit
direct spends; the extra Sword Morph payment retains that behavior.

`regeneration` replaces the base rate and `consumption` drains on top of it, so
the two never merge into one net figure. `system.json.resourceSpendRegenDelay`
suppresses regeneration for a fixed delay after a **direct** spend, which is a
`consumeResource` action. A consumption rate is not a direct spend and does not
suppress anything. Suppression stops regeneration only; a consumption rate keeps
draining.

The timeline splits each advance at every rate-window boundary and every
suppression deadline, so a change lands exactly where the owning cast ends
rather than being smeared across the gap. Both are event-aligned by
construction: a window starts and ends at a sub-action boundary, and a spend
happens at an event.

Vagrant Sword's charge tier 2 uses this mechanism. The pre-charge
has no setting; charging drains 20/s for its 1.2s; whichever release variant runs
holds 0.001/s for its 0.85s; and the base 10/s returns after 2.25s. Both release
variants declare the Sword Morph spend, which only resolves on the three-wave
route, and that direct spend is what suppresses the 10/s for the following 1.2
seconds. Passive rates begin at battle start in the current simulator, so the
opening pre-combat charge does not drain Endurance; its direct release spend
still applies.

Remaining mechanics:

- The export lacks Endurance costs; Vagrant Sword has separately authored costs.
  Battle Anthem T6 and the low-Endurance Spear condition can now resolve.
  Wildfire Spark T3 still needs its cumulative accumulator.
- Sword Morph T0 scales sword-energy damage by 1.5% per directly spent Endurance,
  capped at 30%. The dynamic `enduranceSpent` value excludes the charging rate
  and credits the paid fraction of the undiscounted release cost. General cost
  reductions do not reduce this bonus: paying 16 under Endless Gale counts as
  the full 20. The release action uses `resourceCostTags: []` to exclude
  charge-specific cost modifiers. Insufficient Endurance still reduces the
  credited payment proportionally. T1 opens
  the out-of-combat route; T4 sustains its five-second window. T3 removes Abrasion
  on sword energy against Exhausted and guarantees Affinity on the third wave.
  Shadow Step opens the same five-second window at T1. T6's
  Energy Surge restores 20 Endurance at the start of a three-wave release,
  after its Sword Morph payment, and grants a five-second buff that skips the
  next charge. Its 20-second cooldown starts there and is reduced by one second
  on each subsequent sword-energy hit, including the triggering release's waves,
  up to eight times, using a hidden stack budget.

Damage actions may declare `modifier` using the same requirement/effect structure
as skill modifiers. These resolve against each hit's live state, and participate
in the effect cache identity, so a third-hit modifier cannot leak into earlier
hits. `GuaranteedAffinity` forces the Affinity outcome. Abrasion immunity
uses `convert` with `from: "abrasionRate"`, `to: "normalRate"`, and `ratio: 1`.
The optional `fraction` limits how much of the source rate is transferred.

Mountain's Might T1 applies Qi Imbalance on damaging Splendor Martial Art hits;
Sword Q cancel uses this same hit trigger. Spear Q and its cancel restore
30 Endurance, increased to 60 at T3. T6 restores 8 Endurance on charged hits
against Qi Imbalance, with one shared two-second cooldown. Non-boss Moving
Mountain is outside the current practice-target model: every target is a boss.

Battle Anthem T3 restores 10 Endurance on a Critical or Affinity charged hit,
with a shared 12-second cooldown. The live damage resolver exposes outcome rates;
resource-only `damageOutcome` triggers track a distribution of cooldown readiness
in expected mode and concrete outcomes in sampled mode. Expected resource gains
enter the shared meter as probability-weighted amounts. T6's missing-Endurance
bonus applies only to Charged damage. The user confirmed that T6 removes the
10% charge-cost increase despite the description. The T4 cost rule therefore
requires T6 to be absent, preserving the increase at T4–T5 without changing
the damage bonuses or recovery trigger. At T4–T5, +0.10 and Mountain's Might's
-0.10 cancel before Endless Gale's general 0.8 multiplier. At T6, only the
-0.10 remains: Vagrant's base 20/s drain becomes 14.4/s, or 17.28 Endurance
over its 1.2-second charging phase. Without Gale it costs 24. The separate
Sword Morph release payment remains 16 with Gale or 20 without it.

Insightful Strike T1's damage/leech rules and T6's DOT bonus belong to
Concentration, not to permanent effects. The outcome-state tracker includes the
conditional damage rules only in its active branch. At or below 75% HP, its
damage-based recovery updates self HP after each eligible hit. The same tracker
resolves incoming-damage reduction, including expiry between outgoing hits.
Neither HP effect is exercised by the full-HP, non-attacking dummy.

### Endless Gale naming

The export renders one buff under two names: `Endless Gale` in the Nameless
Spear talent and Mountain's Might T0, and `Long Wind` in Mountain's Might T4. The
correct name is **Endless Gale**, it is the buff Qiankun's Lock applies, and the
user confirmed `Long Wind` is a mistranslation of that same buff rather than a
second effect. Store it as `EndlessGale` only; do not add a `LongWind` alias.
Its base duration is 5 seconds with a maximum of one stack; Mountain's Might T0
sets the duration to 10 seconds. T4
is therefore reachable and grants 3% Direct Affinity Rate while it is active —
the source splits that into 1.5% plus 1.5% against bosses, and Player receives only the first 1.5%.

Daunting Strike's first-hit interrupt retains the request at 0.295 s
(Global 27bf9ab8, timeline 58 graph 11). At this marker clip 158870's
female HP_slot_a_R socket, with root motion removed once and the +1 m
launch offset applied, gives lateral −0.298638642 and forward 2.014731199 m.
The 13 m path and 0.15 m projectile radius bound the maximum reachable
dummy center at `2.014731199 + sqrt((13 + 0.15 + 0.5)² − 0.298638642²)`,
or 15.661464 m. Remove the dummy radius once for the stored hitbox.
This is a strict upper bound even with ideal aim, not a guarantee of
contact inside the bound. The first Q after a retreat to 18 m exceeds it.
Global Normal action 20201101 has priority 2 and enters MOVEPRE before
the projectile request. The ordinary charged Vagrant Sword action 20201006
has priority 1. Energy Surge instead selects 20201116 at priority 3, which
removes buff 10210417 and fires the instant three-wave release. Both
actions enter MOVEPRE at release and MOVEPOST at 0.850s. Neither changes
priority at the 0.755s third wave. Thus Daunting Strike can cancel the
ordinary third wave and be cancelled by the instant Vagrant Sword. The
reverse transitions require ordinary recovery (0.911764706s for Sword Q,
0.850s for the instant release). The display row 20201102 is not the
executing action.
Its damage uses 0.2 times source skill `20201101` at level 100; the two
Relentless Chase follow-ups are excluded. Mountain's Might T1 applies Qi
Imbalance through the shared Martial Art damage trigger at the hit, replacing
the former explicit cast-start application.

### Wind dummy rotation behavior

Wind presets must let Flamelash end through Hellfire depletion. The player
cannot cancel the form manually. Exclude routes that recast it while active
to reset the accelerating drain, even if Hellfire reaches 80 during the form.

Blade of Heaven's Wrath must start while Flamelash is active. The user confirmed
that Flamelash may expire during an already-started cast; its remaining hits
continue with the actual buff state. Do not restore Flamelash or extend its
duration to cover those hits. A new Blade of Heaven's Wrath cast starting
without Flamelash remains an invalid state to investigate.

The 2026-10-20 timing export supplies normal animation-route interrupt boundaries
of 0.466s, 2/3s, and 0.866s for FA2, FA3, and FA4. Hit clocks are unchanged;
FA5’s two Echoes T6 bonus Rodents launch on its final blade hit at 1.023s
(full and Cancel variants); the ordinary coordinated Rodent launches at accepted light attack start.
Passive 4100101 listens for trigger 120 (E_SKILL_START in buff_passive_consts.lua).
Rampage checks range (<12 m) at that instant. The skillStart trigger's
includeSubActions option counts subsequent active stages of composite attacks.
All light cuts use the same Rampage counter as a full cast, including a
zero-second cut. Coordinated attacks inherit the initiating hit modifier.
We assume a launched
Rodent survives a higher-priority cancel after 40 ms and lands 0.500s after launch.
Regular Wind starts at 3.3 m and No Dodge at 2.5 m. Dragon's Breath hits at battle start.
Rodent-only inputs are early Twinblades interrupts. Neither Bladebound Thread
nor Rodent Rampage can cancel them. Both presets go directly from Defense
to Bladebound Thread at +0.280s. For Mystic follow-ups that ignore ping,
the presets explicitly wait 40 ms from the Rodent launch.
The Flamelash requirement for those two bonus Rodents uses resolveAt: skillStart:
it must be active when FA5 starts, and may expire before the final hit. Rampage,
Echoes T6, and distance requirements still resolve when the final hit triggers.
FA5 Rodent retains only its single immediate Rodent.

Enhanced Rodent Rampage checks `battleStarted` on each automatic launch.
Precombat ticks cannot launch an attack that lands after combat begins.

FA1 remains 0.357s and full FA5 remains 1.401s. Both presets use a full FA5
to continue into FA3 during the third Flamelash. No Dodge does this twice during the third window and once during the second. Cancel other FA5 casts on the 1.023s last hit.
Both use World to Sword after the third and final FA5.
A Rodent-only cast can retry the interrupted stage after dodging or
restart at FA1. A timed interrupt on a confirmed blade hit keeps that hit
and its coordinated Rodent. Reserve 40ms for the Dodge input after the hit.
A cut at zero discards all blade hits. Ordinary attacks restart at A1 after Flamelash expires.
Every Bladebound Thread Cancel is immediately followed by Deflect, including
the opening cast and the later Rodent Rampage refresh sequences. Regular Wind's
opening cast connects at 0.41437s. The other casts in both presets connect at 0.4003s. The sphere
opens at 0.385s and the broader cylinder at 0.419s. The first overlap moves the
cancel and its grants together. A full cast after a hit on the dummy uses the nominal boss-fly continuation with hits
at 0.493333333s and 0.697253668s and ordinary recovery at 1.144444444s. The
continuation markers are source timings, and actual contact can vary.

Neither Wind preset uses Medicine. Both start the final Greed at 1 m.

Hellfire remains governed by its accelerating 0.132s drain and Echoes'
Samsara hit recovery. New enhanced casts must start with Flamelash active.
An accepted cast can finish after depletion.

### Bamboocut Dust definitions

#### Cyclone Waltz and Dummy 1 Min

All three Dust presets use BT19, 40 ms, Fire-Poison and Wraithstrike.
Each lands 84 Scarlet Spin hits and 81 Scarlet Spin Resonances. Both finite
routes use Fully Relayed Min with dummy attacks off.

Regular Dust starts at 5.8 m and opens on Piercing Dart sweep 3. Two backward
dodges put the first Spin at 10.90 m. Bubbles and Leaping Toad close to 1 m
for the second Spin. The second Flute and a 0.22 s walk restore range for
the third. Qi breaks at 22.918 and 58.754 s. Attach the second break after
action 8 of the final Waltz so the simultaneous Chime bonus sees Exhausted.

100% PC starts at 5.21 m. Dodge backward and walk for 0.256 s before the
first of four Burn and Bury casts. Bubbles maintains Phantom Chime until
the closing Waltz. The final Defense cancel leaves 31 ms after the last
Burn and Bury hit. Qi breaks once at 25.621 s.

#### Dummy 1 Min Dodge

Fully Relayed Min Dodge keeps the Min gear and replaces Song of Tang with
Breaking Point T6. At BT19 and 40 ms, use Fire-Poison, Wraithstrike,
finite Vitality and Sword Trial dummy attacks. Start at 5.18 m. Ghostly
Step - Umbra and Drifting Lanterns spend 90 Vitality before combat.
Wait 1.98 s after Lanterns, cancel Soul Sweep into Piercing Dart Charge
and start the clock on the first hit of the four-hit release.

Deflect into a 0.36 s Cyclone Waltz to dodge the first arrow at 1.456 s.
The 0.20 s Defense cancel leaves time to walk out for 0.27 s and reach
3.11 m before Scarlet Spin. A full Deflect would leave the player inside
the 3 m splash radius on that schedule. The remaining four arrows land
out of splash range. Dreamwrought Bubbles delays the next Waltz to
17.104 s so it dodges the 17.5 s dummy attack. End the next Waltz at
3.30 m and hold that distance through Flute. Start Rope Dart Backward
Dodge at 41.4 s. The dummy swing at 41.5 s catches the dodge at 4.67 m,
inside skill 92032108's 5 m range, for the third Breaking Point proc.
The dodge finishes at 8.23 m for the final Scarlet Spin.

The three damaging Waltzes start 19.93 s apart to clear the 19.9 s
conversion lockout. Move Burn and Bury ahead of each of the last two
Waltzes to fit all three Soulbreak payouts and 15 Phantom Chime bonus
hits. The final Waltz hit lands at 59.770 s. Qi breaks at 21.834 and
58.270 s.

#### Dummy 1 Min Dodge IV

Fully Relayed Min Dodge replaces Song of Tang with Breaking Point T6. Enable
infinite Vitality and dummy attacks. Start at 4.86 m and use Ghostly Step - Umbra before the first of two Drifting Lanterns casts. The opening
0.354 s Waltz dodges Lantern splash at 1.360 s. The next Waltz and the
backward dodge catch skill 92032108 inside its 5 m range at 17.5 and 41.5 s.
The last Spin starts at 9.08 m. The three damaging Waltzes convert 14
Chime hits. Qi breaks at 21.757 and 54.835 s.

The 17 November export's `20603102.timings.phantomChime` resolves the
single-target nominal sequence. Ordinary hits occur at `0.706 + 0.3n`, `n=0..7`.
Phantom Rally T3 converts the target's Chime charges after the first hit into a
ten-second self buff, capped at five, and suppresses conversion for 19.9 seconds.
The target debuff is removed 0.01 seconds later. Each outgoing qualifying hit
requests one bonus when its 0.4-second cooldown allows and consumes one charge
after 0.01 seconds. Bonus settlement resets that cooldown at most once per
one-second marker. Existing tracked effects, triggered skill cooldowns, clearCD
and authored channel durations model this sequence without a separate damage formula.
Conversion copies one through five charges using explicit threshold applications.

Five newly converted target charges produce bonus hits at 1.006, 1.306, 1.906,
2.506 and 2.806 seconds, then depletion at 2.816 seconds. Regular Dust uses three 3.101 s channels. The PC closer ends at 2.807 s.
Return is a separate skill with a
0.24-second hit and 0.65-second recovery; it cannot spend converted charges.
`CycloneWaltzReturnNoHit` retains the same recovery and removes Phantom Umbrella
at 0.2 seconds, but has no damage contact. The regular Dummy 1 Min preset skips Return. Ordinary Waltz and hitting Return damage
share the Cyclone Waltz breakdown category; converted-charge damage has its own
Cyclone Waltz - Phantom Chime category.
Ordinary full-channel recovery is 3.95 seconds. Rotation ping is paid between
ordered casts, in addition to these nominal clocks. The release uses the Global
20702104 character track (clip 100418 at 1.35×) on the existing hit clock.
The four-hit cancel waits until 0.9 s. In melee, C4 first overlaps at
0.879–0.885 s. The full release runs to 1.9 s so C7 can connect after
its nominal 1.841 s opening. The calculator assumes a 1 m collision stop.
The C1–C7 bounds sample the outer reach of the four animated chain cylinders
on `Bone_Chain_up_5/9/13/17` in the shengbiao weapon graph (clip 2962,
`skill_xlj_03`). Each trigger and its Soul Loss grants share one contact.
The projected reach assumes a continuous interval back to the caster.

Backward Dodge uses the grounded Rope Dart 20700201 locked backward branch
(clip 450474, female binding, 0.9 forward-axis scale). It spends 15 Endurance
and retreats 4.93 m over the 0.4 s recovery. The male binding estimates
5.11 m. Blending and live collision can change these estimates. Ordinary Dodge retains its existing direction semantics.

Burn and Bury checks strictly inside 16.5 m at 0 and 0.5 s. Keep the
Soul Loss and Soulbreak groups separately and settle at 0.53 s. As a separate check on the preset,
sample the C1 and C2 spheres on `HP_slot_a_R` over each active window of
Scarlet Spin clips 304193, 304243, 304218 and 304268. Subtract the character
root because the throws have zero movement scale. With the dummy's 0.5 m
radius the shortest estimated centerline reach is 12.58 m across the two
bindings. Waltz checks the owned phantom at 0.25 s and swaps positions
at 0.45 s if present. The locked summon is approximated at the dummy
center because the live raycast endpoint is unavailable. Return teleports
to the remaining phantom at 0.2 s and consumes it. Return queries strictly inside 5 m of the saved position at 0.24 s, using the
target center. The ordinary channel retains its padded 5 m check. Without a phantom the animation still plays.

The regular preset skips Return.
Return destroys the replacement phantom. Subsequent Bubbles/Spin can summon anew.

Ordinary and return hits use the exported normal level-100 coefficients
`0.28129176`, physical flat `77.922` and attribute flat `42.402`.
The additional calcpoint `2060310204` is explicitly **CN fallback**: fixed level
100, coefficient `3.4717992`, physical flat `961.74`, attribute flat `523.34`.
Its five charges are separate activations, not a stack-count damage multiplier.
Global action/Lua clocks and the accepted Global Android newest-listener-first
dispatcher establish the timing; the Global calcpoint table lacks the bonus
definition. Source evidence: the datamine repository's
`reports/cyclone-phantom-chime.md` and `reports/cyclone-dispatch-queue.json`.
These are nominal eligible-contact clocks, not measured network/input latency.

The Dust presets live at `data/rotation/bamboocut-dust/`.
`dust-dummy-1-min` is the path default.
The 100% Phantom Chime variant, `dust-dummy-1-min-100pc`, anchors battle start on
the four-hit release's first hit, which is why its opener break lands in combat.

Unmeasured damage hits use **0 seconds**, as requested. Unmeasured buff
applications use **cast end**, except user-confirmed applications at 0 and Soul
Loss, which is applied immediately after its corresponding hit.

| Skill                | Temporary values                                                | Existing cast duration                                      |
| -------------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| Soul Sweep           | Three damage timestamps at 0                                    | 1.75 s, source interrupt                                    |
| Piercing Dart        | Measured seven-hit marker series; four-hit release truncates it | 1.841 s full, 0.796 s interrupted release                   |
| Burn and Bury        | Finger snap at 0.53 s, inside the 0.65 s cast                   | 0.65 s, source interrupt                                    |
| Scarlet Spin         | Four source stage markers; duration input controls the chain    | User-entered, capped at 12 s                                |
| Dreamwrought Bubbles | Charge and release split into sub-actions                       | 0.743 s charge + 1.2 s release; Delicate removes the charge |

The 0.743 s Bubbles charge is a retained user-supplied value, not a measurement
replaced by the October 23 export's separate charge-opening/threshold fields. Soul Sweep Cancel at 0 and Piercing
Dart Charge at 1.5 s are user-confirmed rather than timing gaps.

#### Scarlet Spin opening-catch timing (October 23, 2026)

The selected catch policy accepts input at the exported window opening. A catch
does not itself start the next throw: the continuation starts at the exported
gate and is admitted only while the owning Flower Burial application is active.
The queued final throw lands after Flower Burial expires, without a Perfect
Catch or its Resonance. This retains fourteen throws and 84 direct hits across
the three batches. The 100% PC preset resolves 86 Resonances, including five
from Bubbles. Regular Dust resolves 83, including two from Bubbles.
Battle End filters damage at 60 seconds.

Normal stage clocks from `20603202`–`20603205` in the October 23 export are:

| Stage | Catch opening  | Phantom creation | Creation Resonance request | Next throw     |
| ----- | -------------- | ---------------- | -------------------------- | -------------- |
| 1     | 0.615384615385 | 0.746153846154   | 0.976923076923             | 1.076923076923 |
| 2     | 0.416666666667 | 0.583333333333   | 0.833333333333             | 0.958333333333 |
| 3     | 0.545454545455 | 0.727272727273   | 1.000000000000             | 1.090909090909 |
| 4     | 0.454545454545 | 0.609090909091   | 0.881818181818             | 1.000000000000 |

Direct-hit, creation, request, and continuation clocks scale by `1 / 1.3` on
a Fragrant Song throw. Enhanced catch openings have their own source values:
0.295857988166 / 0.252564102564 / 0.349650349650 / 0.279720279720 seconds.
Normal and enhanced continuation admission use the corresponding openings.

`PhantomUmbrellaSummon` now only replaces the Phantom and marks its creation
for the current throw. Each stage requests its Creation Resonance separately
when that throw actually summoned. A catch with no available Phantom sets
`PendingCatchResonance`; the later request resolves that pending catch once if
a Phantom exists. An immediate catch pulse never also sets the pending flag.
Both hidden flags clear at the next throw's start, and pending catch clears
after its request check. Lower-tier every-third-throw summon cadence is retained.

`FragrantSongResonance` remains the owning throw's marker. Each stage explicitly
clears it at the recovery/next-throw boundary listed above, scaled by `1 / 1.3`
on enhanced throws, before continuation starts. It has no fixed expiry; the
start-of-throw clear remains to reset ownership. Creation and accepted-catch
pulses before recovery retain guaranteed Critical and the additive 20% damage
bonus; later pulses do not. An early catch can
ready Fragrant Song for the following throw without granting its bonus to the
current ordinary throw. The source's unconnected request is not counted as an
extra guaranteed pulse. Interruption-specific readiness/damage cleanup and projectile contact latency
remain outside this scheduled-recovery cleanup. Direct-hit and
next-throw timestamps are unchanged, so the existing authored Qi anchors are
retained rather than recalibrated solely for the shifted supporting events.

Dust uses timed Qi steps because later throws are raised by stage
rows. An attachment's trigger ordinal only indexes the anchoring step's
own trigger actions. Recalculate every threshold from the automatic run
when changing the order or timing of the casts.

Out of scope by user instruction: Fading Crimson, Tokens of Gratitude, Song of
Tang HP drain, and Tenacity damage. These are exclusions rather than gaps, so
they are not tracked as outstanding work.

Piercing Dart's seven hits are modelled as `PiercingDartSweep1`–`7` triggered
damage skills rather than seven `damage` actions on one skill. This is deliberate:
Towline Sweep Tier 3 gives each hit a different bonus (0.05, 0.05, 0.05, 0.10,
0.10, 0.15, 0.15) through `skillTag` requirements, and a `damage` action cannot
carry its own tag — tags resolve per skill. Keeping the hits in one skill would
need a per-action tag mechanism, which is not worth introducing for a single skill.
Revisit this if a second skill needs per-action tags. The four-hit release reuses
sweeps 1–4, matching the shared marker series.

The source routes for Piercing Dart are cumulative prefixes of one seven-hit series
measured from the side-button press: `20702101` is the charging stance and reports
no hits, `20702102` is the three-hit release, `20702103` the five-hit release, and
`20702104` the seven-hit release. Each variant is therefore the leading markers of
`[0.099, 0.298, 0.498, 0.796, 1.02, 1.268, 1.841]`, and the cast time is the last
marker it lands: 1.841 s for the full release and 0.796 s for the four-hit release,
which ends at the interrupt. Soul Loss is applied on the same markers as the hit it
belongs to, and its requirement resolves at skill start because Soulbound is
consumed there.

Each sweep's coefficients come from `timings.hitCoefficients` on `20702104`, matched
by the `hitIds` list parallel to `hitTimes` and read at level 100. Each ordinal
lists the collision alternatives observed for it, and every alternative within an
ordinal shares one coefficient, so the mapping is unambiguous. Ordinals 1 and 2
both resolve to the `20702102` 0.3-multiplier curve, so the first two hits are
deliberately equal; the ramp is 0.334122, 0.334122, 0.445496, 0.313564, 0.470346,
0.689664, 1.034496. The per-hit `multiplier` is already folded into these
coefficients, so it is not applied again.

Dreamwrought Bubbles is split into a charge and a release sub-action.
The release uses the character clip's 0.832048 m forward movement, stopping
at 1 m. Although action 20603005 computes mode 2020110201, the release
animation tree has no motion controller consuming that destination.
The Normal description's 20% non-player HP damage bonus belongs to the release
sub-action so both outbound and returning hits receive it. Parent modifiers do
not propagate to sub-action damage. Normal calcpoints `2060320101` and
`2060320102`, layer 1, carry `target_tag_correct: [[8, 0.2]]`; layer 0 omits it.
This is a target correction, represented by `baseDMGBonus` for the supported PvE
targets, not Category 1 `hpDMGBonus`. The October 21 bonus coverage ledger left
this occurrence uncertified, and the October 23 coefficient audit did not verify
its runtime application. Neither audit established complete Bubble bonus parity.
The separate Everspring channel-damage talent is restricted by passive
`31220311` to originating class 108/current art 20603. Bubble's class 104
context, including its Resonance, does not receive that talent; the broad
`ReturningUmbrella` tag is not its eligibility test.

Actions scheduled past a skill's cast time are inactive, and action times are absolute from
the skill's start, so a charge that Fragrant Song - Delicate skips cannot be
expressed inside the release skill. As sub-actions the 0.743 s charge delays the
release, and skipping it slides the two collider markers back to their raw
`0.400` and `0.830` second offsets. The release ends at the 1.2 s source interrupt,
so the skill takes 1.943 s with the charge and 1.2 s without it. This matches the
Drunken Poet charge pattern, and matches how Soul Sweep and Burn and Bury take their
source interrupt as the cast time.

Delicate skips the charge through a conditional sub-action rather than a
`castTimeMultiplier` modifier on it. A sub-action that fails its requirement becomes
an inactive segment contributing no cast time, so the release simply starts at once.
Prefer this over a modifier: modifier requirements are evaluated against live state
when the segment resolves, so a Delicate stack consumed on the parent at time 0 is
already gone by then, and a lone remaining stack cancels nothing. Delicate is
consumed by the release, on the cast the buff paid for.

Both Dreamwrought Bubbles sub-actions set `ignorePing: true`. Input latency is paid
once when the parent is dispatched, and every sub-action past the first would
otherwise pay it again, stretching the skill by 2 × ping. Set it on a sub-action
when that component is not a separate button press.

Charged Combo reduces Soul Sweep remaining cooldown by 0.5 seconds per Piercing Dart
damage hit, with a shared 0.5-second trigger cooldown. Soul-state stacking,
conversion, lifetimes, and cast-start consumption are implemented. Fading Crimson
and Tokens of Gratitude are intentionally ignored by user instruction.
Mode-specific exclusions from Soulbreak recorded damage are intentionally ignored
by user instruction. Fragrant Song's source text describes a 30% faster flight
and accelerated-flight catch; Scarlet Spin applies the source `1 / 1.3` timing
ratio to the next throw, with acceleration on Stage 4. Its damage bonus,
guaranteed crit, and one-use consumption remain implemented. `FragrantSong` and
`FragrantSongDelicate` both last 10 seconds, so a grant made more than 10 seconds
before a throw does not accelerate it.

Rotation `enemyCount` is a positive whole number, defaulting to one. It models
the number of enemies hit for Light Anew and Song of Tang; it does not multiply
damage or replace healing-recipient `groupSize`. Light Anew applies Candlelight
on damage at three or more enemies, reduced to two at T4. Song of Tang T4
grants one extra Tang Melody stack per eligible Martial Arts hit at two or
more enemies, through the existing half-second application cooldown. Song of
Tang HP drain is intentionally ignored.
Scarlet Spin is represented by the castable `ScarletSpin` parent and the
source-tagged `ScarletSpinStage1`–`4` components. The parent applies
`FlowerBurial` for the authored duration and triggers the stage cycle
`1 → 2 → 3 → 4 → 2 → …`; each stage uses the source next-start marker and
level-100 weighted damage values. The entry and catch triggers use
`sourceEffect: "FlowerBurial"` to bind each chain to its original application.
Each delayed stage trigger declares an earlier `queueTime`; its queue-time
source check reserves the next throw before the current throw finishes, while
execution still waits for the source next-start marker. A queued throw can
therefore start after `FlowerBurial` expires, and the parent effective cast
extends through that throw's returned hit. Fragrant Song accelerates the next
throw using the source `1 / 1.3` ratio, so Stage 4 is the accelerated stage.
The rank-13 route starts 14 throws independently of ping. The parent sets
`ignorePing: true`, and queued stages do not opt into `triggerPing`, so input
latency does not shift throw execution or final queue acceptance. The parent clears accumulated catch stacks at the start
of a new segment. Local hit markers from every started stage remain two separate
outgoing/returning damage actions.

The draft has no accepted DPS snapshot and must not be treated as a validated
build or rotation recommendation.

Soulbreak's 5% applier damage bonus uses general `dmgBonus` (Category 1).
Burn and Bury uses `baseDMGBonus: 0.3`, multiplying its direct base hit separately
from Category 1; settlement does not receive this multiplier again. Towline T6
retains its 12% replay and the shared Wildstride/Strayhunt replay adjustment.
In the December 11 Global Lite snapshot `a88da978`, action `207020029` is
counted under Burn and Bury `20702002`. It reuses the animation on timeline
122 with targeting and visual effects. The damage graph belongs to the regular
cast on timeline 156 and uses calcpoints `2070200201`–`2070200204`.
Tang Melody requires HP above 50% through T4; T5 removes that restriction.
Its critical bonus requires both singular `MartialArt` and `DirectDamage`,
matching the modeled originating class-108 skill contexts. The broad
`MartialArts` tag alone is insufficient. Scarlet Spin Resonance retains its
`MartialArt` context, while Dreamwrought Bubbles and ordinary light/heavy
attacks do not gain the bonus. This does not change the stack-application triggers.
Fragrant Song's throw-scoped Resonance marker grants both guaranteed critical
and 20% Category 1 HP damage while active, using the existing throw ownership
and expiry rules. Player retains guaranteed critical hits without the 20% correction.
Light Anew T3 immobilization/lockouts, Candlelight slow, Phantom Rally pull,
and Burn and Bury slow/Breath-hold are intentionally ignored by user instruction.

Towline T6 refreshes/settles target Soulbreak only at distance <= 15m.
Its self Soul Return refresh and Burn and Bury damage bonus are not range-gated.

### Bellstrike Umbra implementation gaps

`InnerTrackSlashCancel` (Sword QQQ [Cancel]) retains both third-cast hits and
ends that component at its second hit, 1.187704707s into cast three. Its total
base duration is 2.510104707s. The component remains in the ordinary third-cast
breakdown category and is hidden from rotation selection with `SubAction`.
The earlier 38 BB preset used this variant for the first QQQ, followed immediately
by Ghostly Step - Umbra. At its configured 40ms ping, the delay before the second
Sweep All is 1.342295293s, preserving its 12-second Empowered River Flow BB
cooldown boundary and the rotation's 38 total Blood Bursts.

### Umbra Sword Trial dummy presets

Sword Special (Inner Balance Strike III, 20202109) selects four forward
rectangles at 0.480, 0.586, 0.724 and 1.266 seconds. Global Lite calcpoints
2020210901–04 extend 4.5, 5.5, 6.5 and 10 m forward and 2.5 m to either side.
The straight-line model samples each reach during the retreat. Damage, Bleed
and the burst check share the same bounds. The initial cost remains on a miss.
The native rectangle filter's treatment of target radius is unknown. Use
the center because a second consecutive Special from 4.763 m missed before
Crisscross in play. At 6.769 m the third hit would otherwise clip the dummy.
Crisscross uses cylinder contact and still lands at 1.3 m.

During the opening Flute, retreat toward 6 m with Dragon Head or 4.8 m without it. This preserves the first charged sword contact and its
battle-start anchor at the action-specific speed. The 40 BB preset remains
the default. Both use Sober Sorrow
before the first Sword Special so the first two bursts benefit from Empowered
River Flow and five Soul-Shaken stacks.

Both routes cast Drifting Lanterns twice. Retreat toward 8.5 m with Dragon Head or toward 8.9 m without it. The short wait after Lanterns leaves the latter charge starting near 6 m. Use Ghostly Step immediately after the first seven-hit Inner Track Slash, then use a full Sword Special to retreat before the second charge.

With Dragon Head, follow the second Sweep All with Sword Special and Crisscross before the six-hit Sober Sorrow. Cancel the next Inner Track Slash after four hits and use a short Defense after the second Flute. Dragon Head lands during Empowered River Flow, Flute and Exhausted. Use five hits of the last Inner Track Slash before the third Flute.

Without Dragon Head, cancel the second Inner Track Slash after three hits. Cast the second Drifting Lanterns before the fourth Sweep All and keep the last seven-hit Inner Track Slash for the fifth Sweep All. Both routes end with a full four-hit Sword Special.

| Preset ID            | Blood Bursts |  Ping | Dragon Head |
| -------------------- | -----------: | ----: | ----------- |
| dummy-1-min-37-bb-dh |           37 | 40 ms | Yes         |
| dummy-1-min-38-bb    |           40 | 40 ms | No          |

For calibration, enable automatic Qi damage on the Sword Trial Dummy with
BT19 Umbra Fully Relayed, Physical Attack Food (+140 to +280), Swallow’s Agility,
Voidrot Script, Fire-Poison Divinecraft and default global debuffs. Record
each settled hit that takes Qi below 100%, 60%, 40%, 30% or to zero.
The fixed values are 99.99% for Jadeware, 59.99% for Convergence,
39.99% for Nameless Sword, Swallowcall, Wraithstrike and Voidrot,
29.99% for Thunderous Bloom T6, Inkwell Fan and Star Reacher T3, and
0% for Exhausted. After Exhausted expires, repeat only the crossings reached
before Battle End. DOTs can remove full Qi during direct-hit immunity.

The bundled schedules use manual Qi events. Attach a direct crossing after
its damage action, including the opening hit. For a DOT or triggered hit,
schedule the event at the first whole millisecond beyond the timeline's
0.1 ms equality tolerance. An event sorted before the crossing hit would
apply bonuses to that hit too early. Compare the fixed and automatic
results at the calibration setup after any timing or damage change.

Zenith starts at 40 and caps at 100. Smolder follows the first Sweep All,
allowing the next full-Zenith burst to extend it through Sword Horizon T3.

Umbra variants share `skillBreakdownCategory` by skill family: Inner Track
Slash, Inner Balance Strike, Second Track Slash, Sober Sorrow, Sweep All, and
Blood Burst. Second Track Slash Stage 1 and Crisscross - Second Track Slash are
separate rotation entries. The old `SecondTrackSlash2Casts1Hit` shortcut inserts
the charged cast set to its Sword Horizon input and the Crisscross cast set to
its one-hit timing. The component IDs remain available for stored rotations and overrides.
Inner Balance Strike III and Crisscross - Inner Balance Strike III are separate
rotation entries with separate breakdown categories.
Composite damage and healing use the subaction reference's `skillBreakdownCategory`,
then the component skill's category, then wrapper attribution. Reference overrides
also propagate through nested composites. Cast statistics
continue to describe the complete composite, and action IDs and damage are unchanged.

The refreshed `local/datamine/wwm-skills-normal-all.json` supplied on 2026-10-08
includes normal-route Strategic Sword per-hit coefficients and attack-animation
markers. These coefficients already include the hit multiplier; importing them
must not multiply them a second time. Level-dependent curves select level 100,
while scalar follow-up curves use their exported value.
Inner Track Slash uses three separate animation clocks: stage one advances at
the 0.3s combo boundary, stage two at the 1.0224s perfect-input boundary, and
stage three finishes at its 1.426s interrupt boundary. All seven damage hits
(one, four, then two) are imported, including both Horizon follow-up coefficients.
Second Track Slash (20202006) rejects standard walking throughout pre-charge
and hold. In `wwm-skill-charge-walking-v1.json` the only direction setter
belongs to the unlocked ordinary heavy branch. The charged lunge follows its
own animation path. Second Track Slash adds 0.2s of pre-charge and a minimum 0.3s charge before the
release. On a successful Sword Horizon perfect input, Crisscross starts at the
0.947s release transition, after four hits. The normal release instead reaches a
fifth hit at 1.801788396s and ends at the 2.013s Normal interrupt boundary. The
fifth hit uses the remaining 55% of the level-100 damage baseline after the
four existing coefficients. The 2026-10-21 export lists the full animation end
at 2.965s. The first-stage special imports all four
hits and its 1.4s interrupt boundary. Sober Sorrow now uses all six exported
hit markers and the 1.996s full-cast interrupt boundary. Its five-hit cancel
uses a temporary boundary at the fifth hit (1.374300296s); actual cancel timing
remains unmeasured. The regular and guaranteed 10-combo five-hit routes require
the same interrupt input. Sweep All's first hit is at 0.26737638636363636s for
basic/Water Drop and 0.30375544363636364s for Spring Surge/River Flow, as
confirmed by the 2026-10-21 14:51 export and the user's buff mapping. The
second hit is at 0.9685594372727272s. Full cast uses the Normal recovery
boundary of 1.7036363636363636s. The presets and older saved Sweep All rows
select the existing 0.304s one-hit cancel. Both hits use the Normal level-100
coefficients for the active stance.

Inner Balance Strike III's full cast keeps all four hits and ends at 1.4s.
The Sword Horizon perfect input switches to Crisscross at 1.063s, after the
first three hits. Crisscross's 0.224s marker represents the confirmed 5m
timing. Its actual contact follows the shared charged sword track and its
full cast ends at the 0.946s recovery boundary. The Umbra presets cancel
Crisscross on contact with Deflect. The direct and controlled clips use
different active windows, and the 6–9m band scales travel to 11m.
Bleed and the Blood Burst
check occur on the hit. Inner Track
Slash's first two stages use the source one-plus-four hit series; the third
stage is the two-hit Horizon follow-up. Second Track Slash is the charged route;
Inner Balance Strike III is the special route. The special applies
Bleed before checking for Blood Burst on each stage-one hit. Horizon follow-up
hits also apply one stack and check at that same hit, including the second hit
of a two-hit route if the first has not reached five. These application/order
semantics are user-confirmed from combat comparison, rather than explicit
tooltip ordering. Crisscross - Second Track Slash has hit timings at
0.22504647s and 0.68347914s and ends at the 1.439166667s Normal interrupt
boundary on Full cast. Ending on either hit requires an interrupt. The Umbra
presets use Deflect at the first hit, when taking the one-hit charged follow-up.

The 2026-10-21 14:51 export records a first-hit marker of 0.094987652s for
Second Track Slash's release and 0.095032667s for the Inner Balance Strike III
follow-up animation.

Damage coverage and remaining omissions:

- Bleed ticks (`2038001`–`2038005`) use the user-supplied per-tick coefficients:
  0.132/0.165/0.198/0.264/0.33 for both physical and attribute damage at one
  through five stacks, without an additional stack multiplier. The existing DOT
  scheduler ticks at application +0.528s, then every 1.023 seconds. Stack additions refresh
  the ten-second duration while preserving cadence. Sword BB clears all stacks,
  then T6 reapplies two, restarting the 0.528-second tick delay. Full Zenith also
  extends the reapplied Bleed through the existing 16-second cap. Clearing or
  expiry ends ticks, and reapplication starts a new timer.
  Sweep All's High Bleed does not detonate Bleed: it keeps five stacks and preserves cadence.
- Blood Burst (`2038006`) uses the user-confirmed physical and attribute
  coefficients of 2.4, supplied on 2026-10-08. The export still lacks its curve,
  but burst damage is now implemented and resolves immediately on its trigger.
- The refreshed export resolves Q stage three and the four-hit charge/special
  coefficients, both charged follow-up cancel variants, and the combined special.
  Their coefficients are no longer placeholders; measured partial-route cancel
  boundaries remain missing.
- Horizon's description scopes its five-stack Blood Burst to follow-up attacks.
  This does not add a global threshold trigger to ordinary Q or charge hits.

Standard Sword Blood Burst clears Bleed on application of 109620 and
schedules 2038006 on that target 0.1 s later without another range test.
T6 reapplies two at the delayed hit while Zenith
exists after the burst's Spirit grant, including the first burst as observed
in the user's confirmed special sequence. Raw Horizon passive `102154301` grants 20 Sword Spirit per burst,
stored as 20 units of the Zenith resource. At 100 Spirit the next burst forces
Affinity; T6 retains 20 and then credits that burst's ordinary 20 gain.
The T4 bonus and T1 follow-up Endurance restore are implemented. T3's full-Zenith
burst extends Bleeding, Smolder, Qingyi's Poison, and Weeping Blood by ten seconds,
capped at sixteen seconds remaining; missing effects are left absent.
Strategic Sword rank 13/14 restores ten Endurance on the first qualifying
five-stack Special hit of each cast. Special stages apply their Bleed stack
before checking the threshold. Their shared `StrategicSwordSpecialBloodBurst`
trigger restores Endurance when the cast-start readiness effect is present,
consumes that effect, then detonates. A hit raising four stacks to five therefore
restores Endurance too; later bursts in the same cast do not restore again.
The Special follow-up declares a `skillStart` action at its own start. This uses
the shared skill-start trigger pipeline with the component's tags, refreshing the
talent's readiness for that second cast even inside a composite rotation row.
Thus two casts can each refund ten; multiple detonations within one cast refund
only once. The composite wrapper remains a display container for these casts.
Ordinary Q/charged follow-up bursts and Sweep All do not use this special refund.
Blood Burst is `DirectDamage`, with `HighBleed` selecting Soul-Shaken's exclusive
High Bleed bonus (10% per stack). It receives no ordinary DOT bonus or
Insightful Strike DOT-only T6 bonus. `Bleed` selects Bleeding attunements and talents.
Legacy special and charge follow-up IDs migrate to the current III/Crisscross IDs
in saved rotations and skill overrides, including component references.
Component-only skills carry `SubAction` to hide them from rotation selection.
Every Umbra skill includes its own current skill ID in its tags.

Sober Sorrow's five-hit cancel and full six-hit route use the source five
0.15 multipliers plus the final 0.25 multiplier. Sweep All uses the description's
0.8/1/1.2 full-cast factors against `20101101`, rather than guessing from its separate
parent curve. Each stance has two hits with a 40%/60% split. The registered
`Sweep All [1 Hit]` cancel includes only the first hit: factors 0.32/0.4/0.48
for Water Drop/Spring Surge/River Flow, scaling both coefficients and flat attack
terms. It excludes the second hit near 0.969 seconds. The November 9 export's
`timings.hitCoefficients` records hit pairs `2010110701`/`02`, `2010110703`/`04`,
and `2010110705`/`06`; heroic 200-suffix variants preserve the split.
Collider timings remain provisional. Water Drop, Spring Surge, River Flow, and Empowered River Flow
are selected automatically when Sober Sorrow ends, using its cast-scoped combo
resource. Every DirectDamage hit during the cast counts, including Solid Foundation;
DOT ticks do not. Wolfchaser adds an extra combo on Sober Sorrow hits with own Bleed
at probabilities 0.6/0.7/0.8/0.9/1 for one through five stacks. Expected calculation
adds probability-weighted resource gains; sampled simulation rolls each gain.
Buff thresholds read this resource at the authored cast end; this expected-counter
model does not branch buff selection at uncertain thresholds. Five-stack casts
are deterministic. The counter resets on each cast and remains available for
diagnostics after the window closes. The explicit five-hit/ten-combo variant
starts with five extra combos and is used for the first Sober Sorrow in the
opener. River Flow and Empowered River Flow Sweep All fill
Bleed to five stacks, based on the user's confirmed behavior; the tooltip only
says that Bleed is applied. Subsequent casts still require those stacks to
remain present; expiry and intervening consumption are not bypassed. The second-cast special cancel
keeps the first Empowered River Flow active through the second Sweep All;
all ordinary Sober Sorrow casts in the draft now start at five Bleed stacks.
Sweep All's defense reduction lifetime and empowered damage leech are missing.
Wolfchaser T3 damage, T6 Soul-Shaken, and the existing three-hit/three-second
rolling-window mechanism for fifteen-second Wine Gu are implemented.

User-supplied Endurance costs (2026-10-08): Second Track Slash drains 14/s
only during its held-charge phase and pays another 6 at 0.3s. A separate 0.2s
pre-charge precedes the 0.3s charging phase, matching Vagrant Sword's explicit
phase structure; pre-charge does not drain Endurance. Its separate
four-hit release does not continue the charging drain. The draft's default
0.3s hold costs 10.2 gross Endurance; a 1.2s full hold costs 22.8. Natural
regeneration and suppression use the shared resource pipeline, including before
battle start. Charging overrides regeneration to 0.001/s; the one-time 6 spend
suppresses regeneration for 1.2 seconds. Continuous
drain changes the tracked meter but, like other charging phases, is not
credited as direct `enduranceSpent` damage scaling.
Inner Balance Strike III pays 40 at stage-one start, for both the four-hit
first-stage route and the three-hit-prefix plus follow-up route. The follow-up
does not pay another 40. Its minimum 50 Endurance activation requirement is
documented but deliberately not enforced, at the user's request. The recovered
held-charge path has no fixed minimum and ends when Endurance runs out; this
draft tracks depletion but does not automatically truncate an authored hold.
Sweep All pays 40 at the start of its selected Water Drop, Spring Surge, or River
Flow component, once per cast. This direct spend also starts the shared
1.2-second regeneration suppression; empowered recovery remains a separate gain.
Endurance checks remain draft diagnostics with the remaining timing gaps,
not validation of the final measured rotation.

The December 12 verified Global `wwm-skills-normal-all.json` export gives
each Umbra opener one charge in both normal and grey variants. Inner Track
Slash (20202101) and Sober Sorrow (20101101) recover in 12 seconds. Second
Track Slash (20202102), Inner Balance Strike III (20202109) and Sweep All
(20101107) recover in one second. Start the cooldown at the opener. Full
and canceled casts share readiness. Combo stages and Crisscross follow-ups
do not spend another charge.

Empowered River Flow's Blood Burst and 20 Endurance refund each have a
12-second action cooldown measured from the qualifying Sweep All hit.
An intervening Sweep can still apply Bleed without triggering either benefit
or restarting either timer. The timeline records the cooldown when it
processes a resource action after its requirements pass.

Incoming mitigation/Tenacity and missing stage-specific Bleed grants still
need source records. General and Mystic skills retain their existing definitions.

### Food choices

Food has two independent categories, each with its own None option. Physical
Attack offers the Solo Level dish described above, while
Endurance offers Swallow’s Agility (巧燕). Both can be active together.
The persisted `food` selection holds Physical Attack; `enduranceFood` holds
Endurance. Legacy Swallow’s Agility selections migrate to Endurance with Physical
Attack set to None, preserving the previous effects.
Endurance (Swallow’s Agility) is available only for Splendor and Umbra and adds
20 to `maxEndurance` through the shared stat pipeline. A saved unavailable food
is treated as None without deleting the saved choice. Comparisons involving
Endurance food rebuild combat with the variant’s starting Endurance and capacity.

### Umbra canceled Stage 1 Slash preset

`SecondTrackSlash1Cancel` uses the existing charge components and a four-hit
release ending at 0.831138954 seconds. Its release preserves all damage and
Bleed applications. The opening hit anchors battle start and the first loss of full Qi.

### Silkbind Wings Preview combat

Wings follows Deluge in the selector and is available without Dev mode with a Preview badge. Its martial arts are
文動霓裳 (Ribbon & Drum) and 杏遊草野 (Fan). Their rotation skills use the
normal layer-zero, level-100 numerical records from `wwm-skills-normal-all.json`.
Alternative hit IDs with identical numerical ownership are not extra hits.
Fan Q uses the tooltip's 0.8 multiplier; special variants use their exported
0.85 or 0.7225 multipliers. Attribute coefficients retain the same baseline as
physical coefficients. The shared damage calculator applies the primary Silkbind
attribute's 1.5 multiplier once; it must not also be baked into `attrCoef`.

The updated export supplies provisional animation clocks. Wings imports the
interrupt clock as the cancelable cast duration when the route identifies the
matching skill animation. Equivalent branches with identical clocks share that
timing. This covers both Drum Q casts, the drum light variant, all three matching
drum heavy casts, and both Fan Q casts. The Pre-VC third-heavy component
interrupts 0.25 seconds earlier (0.5833333333 seconds) when followed by VC. Hit clocks are imported for heavy stages
two and three and the drum light variant; its on-hit 雅意 gain uses that same
clock. These source routes remain marked `audit-provisional`.

Unresolved event timings remain zero. The first Drum Q's collider marker is not
projectile contact, and the second Drum Q and ordinary Fan Q lack hit clocks. The
first heavy uses its own animation's interrupt clock, never the unrelated
`skill_20901001_2` route; its hit clock stays zero. Northwind Sweep uses the shorter `skill_20303105_2` animation route by
explicit selection: its cast duration and three hit clocks are imported. Enhanced Fan Q uses two attack requests at 0.5 and 1.0 seconds, splitting the
existing combined coefficients into the first and second wind fields. Its
connection to Perception is at 1.0 seconds. Global Normal End of Gale
(20303206) sets priority 1000 at release. After a 0.3s delay, the first
dash requests damage at local 0.177333333s. Each additional dash adds 0.4s.
Enemy count approximates eligible targets, capped at four. Only the first
slash damages the selected target. Noble Recovery follows the dash requests.
The `back` event restores priority 2 at 0.7s plus the extra dash duration.
The return animation requests final damage at local 1.014545455s and opens
MOVEPOST at 1.120909091s. The reset requires teleport completion. The model
assumes immediate server selection and teleport confirmation. The December 11
Global branch with buff 1024001 can revisit targets, so distinct enemy count
alone cannot predict the live dash count or reset time on that branch.
`shiftEndWithRecovery` moves the priority reset by the same additive delay as
recovery. The worker accounts for the delay already applied to the selected
cutoff, so extra dashes stay locked and the final hit allows Deflect.
These are nominal callback/request times; unspecified buff and resource event
clocks remain unchanged. Jadebreaker uses user-supplied nominal timings from skill start: ordinary hits
at 0.982, 3.033, and 4.089 seconds; the enhanced wave at 5.235 seconds; and
the Harmony T6 extra wave at 5.435 seconds. Its earliest normal cancel is
5.852 seconds. The enhanced component starts at 5.235 seconds and places its
extra wave 0.2 seconds later. These timings assume immediate melody selection,
an immediately starting rhythm clock, and earliest perfect inputs. Position
synchronization and ring contact may delay actual landing; selection UI handoff
delay remains unverified. Dawnsun uses the same immediate-selection and earliest-perfect-input assumptions:
melody selection becomes available at 0.566 seconds, ordinary hits land at
0.982 and 2.963 seconds, the enhanced hit lands at 5.165 seconds, and normal
cancel is available at 5.920 seconds. The selection milestone is documentation,
not an additional delay on these skill-start-relative times. Buff applications and other
mechanic-event clocks are unchanged where unresolved.

Jadebreaker's modeled Perfect inputs grant 10% Category 1 damage on the two
ordinary waves after graded inputs and 15% on both enhanced finisher waves.
The opening melody-selection wave has no graded input. Buff 200243 and
passives 2002431/2002432 check wave tags 21001105011/21001105012. The finisher's
second wave still requires Harmony Song T6 and Radiant Drum. The damage
increase feeds automatic Qi through the settled HP damage.

Both one-minute Wings presets use fixed Qi events against the
Sword Trial dummy with finite Vitality. Northwind Sweep advances from 10 m to about
6.3 m on Jadebreaker and from 8.6 m to about 4.9 m on Dawnsun. Its three checks use the position at 0.264 s and
miss.
Below 2.5 m Northwind uses the
backward clip to reach 3 m. From 5 m it uses uncorrected forward travel.
End of Gale approaches and then teleports 1.5 m behind its saved start
at 0.7 s. The return marker faces the target. Ribbon Heavy advances,
retreats and advances again under animation control.

With Fully Relayed Min at BT19, Simmering Fish Slices, Wraithstrike and
Fire-Poison, both routes land four Ripples at 100 Noble Will each.
Target auto attacks are off. Use Deflect for the Jadebreaker opener and Defense for the shorter Flute cancels.
The fixed Qi events reproduce automatic damage at 40 ms. Recalibrate
both schedules whenever the routes change.

Cast Ripple on cooldown to maintain buff coverage. At 40 ms ping the
normal interval is 20.04s. For a normal recharge, two heavy combos through
Rhythm of Accord, Crane's Cry and End of Gale restore 100 Noble Will
(20 + 20 + 30 + 30). Harmony Song T4 refills Noble Will and resets Ripple
once when Rhythm of Accord or Crane's Cry hits during Exhausted. Follow
that reset immediately with Ripple.

Keep Jadebreaker near 7.5 m for all four casts. The three ordinary waves
miss at 8 m against the dummy even when the enhanced rings can reach it.
Move to 6.6 m during Flute of the Tides and cancel with
Deflect followed by a 0.63s delay. Boundless Bloom's first hit starts combat. Use Crane Wings
and End of Gale, then wait 0.06s before Crane's Cry to align Yi River
stacks with Ripple one. Cancel the recovery with ordinary Deflect.
Approach for 0.18s after Ripple one. Start the first heavy combo at
7.26 m and separate it from the second with ordinary Deflect. Follow Crane
Wings with Verdant Gust, a third heavy combo and Crane's Cry. Cancel with
ordinary Deflect, retreat for 0.32s and use End of Gale. Retreat
during Flute to 7.5 m, cancel with Defense and wait 0.138s. Ripple two's
second enhanced hit breaks the dummy at 30.014s.
Retreat to 8 m during the 0.44s delay and use Crane Wings. Return to 8 m over
0.12s so Tangled Gauze lands before Crane's Cry. Cast Ripple immediately,
then use Boundless Bloom and approach to 5.63 m over 0.624s. End of Gale returns
you to 7.13 m. Separate two heavy combos with Deflect. All five heavy combos
land all four hits. Use the Crane combo and cancel Crane's Cry with
ordinary Deflect. Spend the last 50 Vitality on Flute while moving to 7.5 m
for Ripple four. At 40 ms the first Boundless Bloom hit at 59.397s triggers the
sixth Morale Chant strike. The second hit lands at 59.897s.

Dawnsun uses Dragon's Breath to apply Combustion and Intoxicated.
Cancel the first hit with Defense. Follow Boundless Bloom with two
Drunken Poet strikes to close the distance. Cast Serene Breeze at
1 m and follow with End of Gale so the next
Dragon's Breath hits just after Combustion expires.
Cast it immediately after Ripple one and cancel its first hit with Defense before
three Drunken Poet strikes. Use Crane Wings and Crane's Cry while Radiant
Drum is active. Cancel Crane's Cry with ordinary Deflect, then use Verdant
Gust and End of Gale. Separate the next two heavy combos with three
Drunken Poet strikes. The dummy breaks at 44.629s, just before Ripple three.
After Ripple two, use a heavy combo and the Crane combo. Cancel Crane's
Cry with ordinary Deflect. Cast Serene Breeze at 1 m and wait 0.065s
before Boundless Bloom so Combustion lasts into the final Poet chain.
Cancel Dragon's Breath after
one hit with Defense. Use four Drunken Poet strikes and End of Gale so
Ink Rhyme covers the last Ripple hit. End both cycles with a heavy combo
into Ripple. After Ripple three, use two Drunken Poet strikes, Crane
Wings and one more Poet strike. Crane Wings allows the final strike
to restart at strike one. All 15 strikes trigger Combustion explosions.
Use Crane's Cry and cast Ripple
immediately after the reset.

Charged light
羅袖動香 followed by VC remains selectable. Charged light uses numerical skill `2100100101`: five
0.135 hits and one 0.19 final hit, following the explicit damage table rather
than the conflicting maximum-eight-hit tooltip. Its user-confirmed time to connect to VC
is 2.033 seconds: 0.2 seconds of pre-charge plus 1.833 seconds after pre-charge.
Flat attribute bonuses use the unscaled level-100 source values (39.15 for each small hit and 55.1 for the final hit); the shared primary-attribute multiplier applies once, including to these flat terms.
Individual hit clocks remain zero because they are unresolved. It carries both `Light` and
`Charged` tags.

`RibbonLightChargedVC` and `RibbonHeavyComboVC` are selectable composite skills
using the shared `subAction` mechanism. The heavy composite uses
`RibbonHeavy3PreVC`; ordinary `RibbonHeavy3` keeps its longer cast for stored
references. Heavy stages and charged light carry `SubAction` and are hidden from
rotation selection. The composite wrappers ignore ping; each component retains
its own input latency, preserving the original separate-input timing. Both
presets use these composites. Wings damage skills and components carry their weapon-family tag (`Fan` or
`RibbonAndDrum`) for Art affix matching, independently of their `weapon` context.
Wings skills omit descriptions; unresolved timing
details are maintained here.

`EndOfGale` is the internal ID for End of Gale (formerly `FiendishSquall`).
End of Gale is a Heavy Varied Combo and carries both `Heavy` and `VariedCombo`
for damage-bonus matching. 墨韻 is displayed in English as Ink Rhythm; its
internal ID remains `InkRhyme`.
`RhythmOfAccord` is the internal ID for Rhythm of Accord (鼓樂和), formerly
`HarmoniousDrum`; composite skill components and eligible-hit rules use the new ID.
Rhythm of Accord is a Light Varied Combo and carries both `Light` and `VariedCombo`
for damage-bonus matching.
`VerdantGust` is the internal ID for Verdant Gust (一扇生息), formerly `Rustling`.
Saved casts, skill overrides, and nested skill references migrate to the new ID.
Crane's Cry uses `CranesCry`, migrated from `CraneCry`, through the same mechanism.
The shared skill-ID migration preserves saved rotations and skill overrides,
including skill tags and nested references.
End of Gale reapplies the 20-second Driftbreeze buff on its first hit, so later
loops omit Fan Special. Its application action is appended to preserve stored
action indexes. The editor displays 雅意
from worker state on rows and actions. Cooldowns and the imported cast clocks
advance the timeline even where a hit still has a zero placeholder.

雅意 is represented by `NobleWill`, initially 100 with a cap of 100. Drum
specials consume all of it. The requested single-target loops restore 30 from
鸞鶴引聲, 20 from each 鼓樂和, and 30 from 煞盡東風 with 風知意 T3.
No preset resource-refill event is used. Each Fan Perception dash attempts 30 雅意 recovery through a triggered skill
with two shared cooldown uses per 15-second window. The editor enemy count
selects up to four dashes; the third and fourth recovery attempts are rejected.

扶風 and 爍鼓 activate the rank-13/14 talents and 弦墨篇 penetration rules.
Paired 扶風 grants 6% attribute attack, rising to 12% with 風知意 T6;
爍鼓 grants 6% all attack, rising to 12% with 相和歌 T6 and 18% with
風知意 T6. 相和歌 T3 enhances normal Jadebreaker Critical damage only while 爍鼓 is active; T6
adds the second enhanced beat and its Critical bonus. 墨韻 lasts 18 seconds
at 風知意 T4. Dawnsun shield-active markers and damage reduction are modeled; shield absorption
amounts and interruption refunds remain unmodeled. The exhaustion
reset applies on 鼓樂和 or 鸞鶴引聲 damage against an Exhausted target.

The Cloudshear build copies Deluge's Etherwrath minimum-attack gear at tiers
96 and 100, replacing Fan boost with Ribbon & Drum boost and armor attunement
with 文動霓裳 Special damage. It equips 相和歌, 風知意, 弦墨篇, and
Morale Chant at T6. The Full Min Build preset retains this setup and affix choices, with every base and
additional affix at its tier maximum and the existing maximum attunements.
Ribbon & Drum gear uses the template Fan's base values and
affix availability pending a dedicated equipment export.

Cloudshear and Etherwrath are available for Wings and Deluge. Cloudshear retains the
77.8 minimum Physical Attack two-piece bonus at four pieces. Its self buff,
裁雲·翊 (`buff.json` 109804), grants 6% to each applicable channel's damage-scale
pool and 6% healing for 15 seconds, capped at
one stack and refreshing its duration on reapplication, when Fan Q applies
扶風, Drum Special applies 爍鼓, or Soulshade Umbrella applies either variant of Floating Grace at cast time +1s. The automatic 扶風 application when 爍鼓
expires does not trigger Cloudshear. Ally application is not part of the dummy presets.

寸草心 T2 uses the first Void Attack table, matching Celestial Vigor
(19.9–39.9 at Solo Level 21). Its alternative table is not added. Solo Level
arrays prepend the application's index-zero slot to the source levels.

### Wings attunements

The tier-96 and tier-100 item exports share five Wings attunement categories.
文動霓裳 covers Martial Art, Special, and Light/Heavy/Varied Combo damage;
杏遊草野 covers Martial Art and Heavy/Varied Combo damage. Derived attacks
use the existing VariedCombo tag. Armor rolls use the shared level-based limits
(6% at tier 96 and 7% at tier 100); the two tiers import into the same keys.

Blade's Will triggers and 寸草 damage bonuses match `Light` plus `VariedCombo`
or `Heavy` plus `VariedCombo`, without skill-ID exceptions or combined category
tags. Its T6 bonus additionally retains the Drum Series scope.
寸草心 models PvE 寸草 stacks using the editor target count: three targets
(two at T4) unlock eligible-hit applications; T4 gives two stacks at three
targets. Stacks cap at five, last five seconds (eight at T1), and increase
eligible damage by 2% per stack (4% at T3), with the T6 five-stack bonus.
Target count is a proxy for simultaneous hits, including the Fan perception
route; per-target hit tracking and PvP effects remain unimplemented. See
[wings-implementation-audit.md](wings-implementation-audit.md) for remaining gaps.

The Wings Fully Relayed Max Build uses Max Physical Attack weapon base affixes. At BT19, the Drum takes Agility in place of Momentum so the helmet can take Power while keeping All Mystic Skill DMG Boost. This gives seven Power rolls and preserves total Agility. Tier 96 and tiers 105–120 retain Momentum on the Drum.

Official item imports map Ribbon & Drum Art affixes 9793032/9794032 (tier 96)
and 10193032/10194032 (tier 100) to `ribbonAndDrumDmgBoost`. The item exports omit these affixes' name fields; the user-provided
Traditional Chinese label is 舞綾鼓武學增傷.

相和歌 T6 昭陽 enhanced wave extends existing 爍鼓 by four seconds at
5.165 seconds, so the initial 6.5-second buff expires at 10.5 seconds from
cast start. With only 扶風 active, it grants four seconds of 爍鼓 instead.
The game caps this extension at ten seconds remaining; that cap is documented
but not enforced because the modeled route cannot exceed it.

Wings has four fully relayed attack layouts: Double Min (Min Physical and Min
Void/Silkbind), Min (Min Physical and Max Void/Silkbind), Min Attribute
(Max Physical and Min Void/Silkbind), and Max (Max Physical and Power). Graduate retains its non-relayed Min layout and maximum rolls.
Double Min, Min, and Graduate require eight Agility rolls, one
additional affix on every equipped piece, at both tiers. Missing Agility replaces
Critical Rate or attribute attack, choosing the higher average preset DPS.
This requirement takes precedence over the former twenty-attack-roll and 79%
effective-critical-rate constraints. Max weapon bases are fixed to Max Physical.

Affix optimization uses the average DPS of the Jadebreaker and Dawnsun presets,
Simmering Fish Slices, Fire, no script, and default global debuffs at
breakthroughs 17/18. After applying the Agility and weapon-base constraints,
the remaining attack rolls stay fixed to preserve each layout. Remaining
additional affixes other than flat attack are optimized by repeatedly accepting the best
eligible single replacement until none increases the objective. Required
Agility stays fixed in Min layouts. Weapons, sets, Inner Ways, armor bases, and
attunements remain fixed. These are constrained local optima, not a global search.
A weapon cannot combine Void and Silkbind rolls of the same attack bound.
Physical penetration remains the selected attunement for every layout.

Double Min requires twelve Min Physical and eight Min Silkbind rolls, including
Min Physical weapon bases, while retaining eight Agility rolls. The 12/8 split improves both preset rotations at both tiers compared with 10/10. Additional offensive affixes
may be replaced only when neither preset rotation loses DPS. The tier-100
layout moves Precision from weapon/accessory rolls to the helmet to meet this
constraint. Min Attribute requires ten Min Silkbind, ten Max Physical, and three Agility rolls at both tiers. Its remaining Agility/Critical/Power positions are filled with Critical Rate or Power by enumerating legal assignments and selecting the highest two-rotation average DPS. Existing Precision and damage-boost affixes remain fixed. Both tiers select eight total Critical Rate rolls, reaching 79.83% effective crit at tier 96 and 79.21% at tier 100 with Simmering Fish Slices. Remaining fills use one Power roll at tier 96 and two at tier 100; an additional crit roll lowers the objective.

### Wings supported-effect corrections

墨韻 applies after the final Perception hit, including enemy-count dash delays.
Its T4 upgrade adds 5% to the original 5% while preserving Fan/Drum Series scope.
弦墨篇 T6 replaces previous penetration and limits its extra 12 penetration to
Drum Series. Its qualifying attack buffs include both Floating Grace variants.
裁雲·翊 uses damage/healing bonuses rather than attack-range bonuses.

Envigorated Warrior uses existing incoming/outgoing triggers and timed buffs for
its disable, Cage, escape and T6 mark. Incoming damage belongs to the modeled
target; no separate attacker identities are inferred. Morale Chant healing
applications share Yi River’s two-second application cooldown, and T6 damage and
healing payloads share their ten-second cooldown. Below-T4 random self stacks
remain unsupported. See [the Wings audit](wings-implementation-audit.md) for
remaining mechanisms and draft Flourishing Notes timing limits.

### Global Wings support

The Global Buffs Wings selector uses permanent expected bonuses for other paths:
Support assumes Harmony Song T6. Ally Cloudshear contributes 2% to each
applicable channel's damage-scale pool and 2% healing; Yellow weights Tailwind's 3%
attribute attack bonus by 13.5/20 and Radiant Drum's 12% Physical/all-attribute
attack bonus by 6.5/20. Blue uses 9.5/20 and 10.5/20 respectively. Full uses
Cloudshear and Radiant Drum at full coverage. These weighted effects do not
activate local Tailwind/Radiant Drum states or grant Wings talent bonuses.

For the locked Wings weapon pair, None and Yellow add no effects. Blue overrides
local Radiant Drum applications to 10.5 seconds; Full uses 20.5 seconds. Both
disable Dawnsun's extra four-second extension and its fallback application.
The existing global effect-definition modifiers express the duration overrides,
and persistent support markers select them. Comparisons rebuild the timeline
because changing this selector changes Wings buff expiry events.

### Breaking Point cooldown indicator

Breaking Point's T6 dodge proc applies the visible `BreakingPointCooldown`
marker (BP CD) for its existing 15-second triggered-skill cooldown. The marker
has no stat effects and does not gate ordinary Disintegration stacks or Vitality
recovery. Only an accepted proc applies it; blocked dodges cannot extend it.
The triggered skill remains the authority for cooldown eligibility.

A successful proc replaces ordinary Disintegration (10245331) with five stacks
of DodgeDisintegration (10245332) for five seconds. Both use dispel group 10245331. On Global, the next qualifying hit against an Exhausted target
replaces the dodge buff with one ordinary stack. Subsequent hits rebuild
the stack count. This follows passive 102453401 and the default initial stack
in the extracted Global data (27bf9ab8), pending live confirmation.

CN and CN Preview exclude active dodge stacks from 102453401. Exhaustion hits
refresh the active variant to five seconds at T6, preserving the dodge extension
count. A refresh can shorten a previously extended timer. On a hit that also
extends the buff, the simulator applies the refresh before the triggered
extension. The live order is unverified.

### Forgetfulness cooldown

Forgetfulness's application has no internal cooldown. Grave Frost consumes the
active Forgetfulness at cast start and applies the 5.5-second Forgetfulness
Cooldown (忘機調息) only when that cast used Forgetfulness. Snowbreak Spring at
Frost-Clad Night T6 removes this cooldown buff on an Exhausted target, then
checks the live buff state before granting Forgetfulness. Other targets cannot
receive a new grant while the cooldown buff is active. An unused Forgetfulness
expiring does not start cooldown. The Global 2.4 values now belong to Current.
Saved `cn-2.8.5` selections fall back to Current because the preview is retired.
The implemented changes do not imply full coverage of the November 13 update.

### Global 2.4 target-specific damage bonuses

Global 2.4 moves Nameless Sword’s Sword Energy talent bonus (the
existing Maximum Physical Attack steps, capped at 20%), Jadebreak’s 10% boss
branch, and Fragrant Song’s 20% bonus into `targetCorrectionBonus`. The latter
applies to all four Scarlet Spin stages and their Fragrant Song Resonance hit.
Existing requirements, guaranteed critical hits and casting speed remain intact.
Jadebreak’s separate 30% projectile bonus stays in Category 1. The simulator’s
existing PvE target assumptions remain unchanged. Unspecified timings,
coefficients and other balance changes are not inferred from these changes.

### Global 2.4 Strength rotation

Mixed Dummy 1 Min IV opens with two prepull slides. Fleeting Trace upgrades
the first, second and fourth pending Slashes to Stabs. The third slide
selects Stab on contact. The first Dragon's Breath precedes Stab on Heng. The bundled
Double Stab, old Mixed Infinite Vitality and Mixed Smolder Poet presets are retired;
saved custom rotations are preserved. Mixed Dummy 1 Min IV uses the eighth Fleeting Trace hit as its battle anchor and a
60-second cutoff. See [the filler/Vitality review](strength-global24-rotation.md).

### Global 2.4 known-value updates

The [November 13 English balance announcement](https://www.wherewindsmeetgame.com/news/official/1113PathBalance.html)
supplies the following balance changes. Timing changes are documented separately
below.

| Area                | Current behavior                                                                                                                                                                                                                                                                                                            |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Splendor            | Jadeware lasts 12 seconds. Mountain's Might T0 makes Endless Gale last 12 seconds. Both Qiankun's Lock variants require Nameless Sword equipped to grant Endless Gale.                                                                                                                                                      |
| Jade pursuit talent | The existing low-Qi pursuit condition grants 15% Critical DMG instead of 30% Critical Rate. Other talent bonuses and the existing low-Qi threshold remain unchanged.                                                                                                                                                        |
| Thunderous Bloom    | The active Spring Thunder damage window grants 10 Physical and Silkbind Penetration instead of 15% HP damage. T1 inherits the former T4 five-stack cap. T4 adds 10 more penetration. T6's existing refund rule also accepts Qi Imbalance, Bone Corrosion and Empty Peak, sharing its existing two-second cooldown.          |
| Wind                | Bone Corrosion lasts 20 seconds against modeled PvE targets, grants 10% Qi damage for Light Attacks outside Equip PvP, and grants Light Attacks 5% HP damage below 40% target Qi. Mortal Rope Dart's talent accepts Bladebound Thread or Coiled Dragon. Coiled Dragon itself remains unimplemented.                         |
| Kite                | The one-Heaven's-Will refund belongs to T4 and triggers once per End cast without the former 18-second cooldown. T6 retains the existing four-bar consumption/enhancement and adds a 25-second target debuff after a four-bar End hit. The applier's subsequent End hits gain 8% HP damage per stack, capped at two stacks. |

Qi bonuses remain data-only: they do not reschedule authored Qi depletion events.

### Global 2.4 source boundaries

The November 12 datamine report `global-24-cn-balance.md` supplies the following
current values, with original row/action evidence in its adjacent JSON.
The November 13 Global export confirms the selected changed records. These values
now apply to Current; the Global 2.4 preview selection has been retired.

| Area                             | Implementation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moon Shatter Spring              | NPC weights are .75/.75/1 for the ordinary route and .4375 four times plus .75 for Windrider. These replace the old 1.45 total, rather than stacking with it. Coefficients and flats scale together; hit clocks and Airborne alternatives stay intact. At skill Lv100 the Windrider totals are 7.54635 per coefficient, 2087.5 Physical flat and 1137.5 attribute flat.                                                                                                                                                                                             |
| Empty Peak                       | Inkwell Fan's existing talent applies a caster-owned, one-stack ten-second target debuff on outgoing pursuit damage adjustment. It grants 5% Qi damage to the applier; later applications renew the deadline. A generic `beforeDamage` setup trigger runs before settlement and refreshes that action's tracked-effect snapshot. Thunderous Bloom recognizes the anomaly. Exhaustive other Qi-Anomaly consumers are not inferred from this classification.                                                                                                          |
| Might conversions                | Thundercry selects .132 Defense per steady Constitution when Constitution exceeds Power, otherwise .264 Max Physical Attack per steady Power. Stormbreaker selects 10 HP per Constitution or .264 Min Physical Attack per Power. Ties select Power. The old max-stat conversion is replaced. All recovered rank 1–21 input caps are represented without changing Global rank availability. Conditional formulas freeze against the same raw talent snapshot as existing STEADY formulas.                                                                            |
| Formless T2                      | Celestial Vigor, Blade's Will and Volutefit use the complete curve1421 world-level mapping, including empty levels 1–4, instead of curve1521. Other tier effects remain intact.                                                                                                                                                                                                                                                                                                                                                                                     |
| Peerless Stance                  | The three-second non-boss buff is granted by Daunting Strike and Qiankun's Lock only against Player. Only Vagrant's charge phase runs at 1.5× speed; the .2-second opening and release clocks remain intact. Sword Morph admits the three-wave route without Shield while Peerless is active, and that release consumes it. The absent Legion Crusher action route is not fabricated.                                                                                                                                                                               |
| Vile Condemned                   | The modeled immediate-release prefix is .643 seconds, or .323 seconds when Soaring High is active, at least three Heaven's Will are available, and End is off cooldown at entry. The fast route shortens the .40-second gate to .08 seconds. Release-relative hit clocks are unchanged.                                                                                                                                                                                                                                                                             |
| Dreamwrought Bubbles             | The charge threshold reduction removes .14 seconds from the retained .743-second charge, producing .603 seconds including existing .003-second overhead. Continuous drain is 14 Endurance/second after the unchanged .24-second opening. The hold-drain buff is bounded to 1.3 seconds; the preset uses the threshold release. Delicate still skips charging. Release recovery is 1.0 second in the changed Global route; authored hit clocks remain unchanged.                                                                                                     |
| General's Bane                   | The regular faster Q branch uses .615384615 seconds and Slash uses .576923077 seconds; the slower .708-second Q2 is unchanged. Alternate faster animation branches are not globally substituted. Strength's prep delay absorbs the Q reduction to retain Drink's countdown placement.                                                                                                                                                                                                                                                                               |
| Seasonal Edge branch definitions | Spring restores 10 Endurance on application and 5 per qualifying hit, capped at 40 additional Endurance; Winter reduces incoming damage by 10% and adds 50% Endurance cost to Dodge (class13), Jump (classes21/22/23) and Sprint. Explicit branch-buff applications use these rules. The random-outcome evaluator still supports damage and Yield Vitality, not Spring/Winter Endurance budgeting; these resource consequences must not be claimed for automatically sampled/expected Seasonal windows. The unknown continuous-control threshold remains untouched. |

The reported Zenith follow-up .946→.650 MOVEPOST / 1.22→1 POST gates do not map
to a currently authored full follow-up skill: the preset uses its existing
.244-second one-hit cancel route. That route remains unchanged rather than
assigning a generic cancel gate to a different cancel. The full follow-up change
is not applicable to the current rotation, not an outstanding implementation gap.
Stygian Freeze's unknown
playback factor, its distinct named interrupt permission, Wind's unresolved
proc/contact/application clocks, and Phantom Rally's unresolved stack replication
remain untouched. Phantom Rally's event parameter 1 is not a +100% multiplier.

Greed Bane: Soul and Hidden Sword: Thrust have no authored
skill route here, so their new behavior cannot be wired without supplying that
route's missing combat data. Guild War and Perception Forest changes are outside
the simulator's current encounter model.

### Refreshed export decisions (2026-10-15)

Hawkwing uses 1.8% Physical and Bellstrike Attack per tracked stack, matching normal buff 107031. Adaptive Steel unlocks its 3% Bellstrike damage stat at T5, not T4. Seasonal Edge T0 lasts ten seconds; T1 remains twelve. By explicit user decision, retain the existing T6 one/two/three-effect probabilities and unconditional Winter exclusion despite the export’s different wording. See [datamine-balance-audit.md](datamine-balance-audit.md) for other pending differences.

Bursting Nine’s second volley retains its 50% strength while using the same 30% then 20% repeated-arrow decay as the first volley. The seven-hit variants retain the first seven arrows of each volley, totaling 230% of the first arrow per volley before the second-volley multiplier. They share the original timing, resource costs, and cooldown group; the two-shot variant lands fourteen arrows in total. Rank-14 Phalanxbane Blade and Mortal Rope Dart use the existing no-flat-attack coefficient exception at 0.725%, scoped to their own martial-art tags. Anxi Soldier variants owned by Snowparting Blade do not inherit Phalanxbane’s talent.

The attack-food key `SimmeringFishSlices` is retained for saved selections and represents the current Solo Level dish. It replaces the previous food rather than adding a second option. Older benchmark notes naming Simmering Fish Slices describe their original setup.

## Set bonus equipment tiers

Weapon, armor, and bow/ring set base-stat bonuses follow the selected
breakthrough's Solo Level: 17 selects equipment-tier 96 values and 18 selects
equipment-tier 100 values.
Set base-stat values use the same `bySoloLevel` tables and shared
`effectForSoloLevel` resolver as Inner Ways. Tables use actual Solo Level
indices 17 and 18 for the corresponding equipment-tier values. The resolver
handles both `rawStat` and `stat` before character and worker calculations;
four-piece triggers, conditions, and conditional damage/healing bonuses are
preserved. Missing table entries throw rather than reusing another level.
Values come from normal item-set two-piece curves in
`local/datamine/wwm-item-sets.json`. Starweave and Tiltrim lack exported
curves and use the shared minimum Physical Attack curve matching their
existing 77.8 bonus (90.6 at tier 100); Brimflow likewise uses the shared
Physical Defense curve (39 to 45.4).

## Enhancement and Arsenal Solo Level progression

`data/system.json` stores cumulative Enhancement totals as one authored effect;
`data/arsenal.json` stores attack in each Arsenal’s channel plus its HP bonus.
Both use the shared `bySoloLevel` tables and `effectForSoloLevel` resolver before
the character sheet and worker bundle consume them. Values are the normal
variant from `local/datamine/wwm-solo-levels.json`, including the exported HP
that was missing from Arsenal and understated in the old Enhancement slot list.
The supported Solo Levels are 17 and 18; no interpolation or fallback is used.

Tier-100 Wings and Kite presets use All Mystic on helmet and chest,
replacing their previous Silkbind/Bamboocut or Power rolls. Kite Max moves
helmet Critical to the left weapon in place of Power before replacing that
helmet Power with All Mystic, preserving its Max Physical rolls. Tier 96 stays
unchanged. These tier-100 choices supersede the earlier fixed attack-roll
counts for Wings Double Min.

Tier-100 Fully Relayed Umbra uses Momentum on greaves and Max Void Attack
on the left weapon; tier-100 left-weapon attribute rolls must use Void. Among legal replacements of its additional Momentum
rolls with Affinity or Max Bellstrike, including optional helmet/chest All
Mystic replacements, the highest 38-Blood-Burst preset DPS uses seven
Momentum, three Affinity, one Max Void Attack, and no All Mystic additional
rolls. Comparison uses breakthrough 18, Clay Oven Flatbread, Fire, no script,
default global buffs, and the preset ping; other affixes and setup stay fixed.

### Global cast cooldown audit (2026-12-12)

The verified Global export `2026-12-12_01-19-36-731_+0000-3d6FGJ`
(manifest `78177b4d619b847ef725bd4ad691979312bcb785237787e486f3b55c3a55a55f`)
covers normal, Mystic, mechanism and Inner Way skills. Compare
`cooldowns[].seconds` and `charges[].count` for the normal variant, including
layer 1 for Bolt. Of 304 definitions in 27 skill files, 158 have an interrupt
source (129 distinct IDs), and 148 of those definitions have an exported
cooldown row. This includes zeroes and repeated timing sources. The other
definitions include components, generated damage and proc helpers. Do not
assign an opener's cooldown to every damage event.

Timing and miss routes inherit their source's cooldown group, defaulting to
the source ID. This also applies to saved legacy IDs. Keep explicit groups
for distinct definitions that spend the same use. For example, both Ghostly
Steps forms use 2300065 (60s). Dragon's Breath 2300032 starts a 6s window
or 12s with the Smolder enlightenment, as specified by its upgrade. Serene
Breeze 20000104 uses 20s and World to Sword 2300082 uses 40s. Dragon Head
Tide's upgrade removes the base skill's miss refund. Summon Lightning is
mechanism 75120051 (30s).

| Owner                                   | How to reconcile the export                                                                                                                                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Panacea and Soulshade                   | Morning Drizzle 20301102 (14s), Cloudburst Healing 20301101 (20s), Endless Cloud 20301121 (1s) and Floating Grace 20602101 (30s) have separate clocks. Echoes and its Fan QQ route share 30s with a Mending Loom T1 override.                                                                                 |
| Inkwell and Vernal                      | Moon Shatter Spring's pursuit 20302105 and timing source 20302103 both export zero. Unfading Flower spends 20601103 on release after the silent resource wait. Spring Sorrow starts at one use and Blossom Barrage raises the cap to two or three. Its five-second reductions carry into sequential recovery. |
| Bolt and Wind                           | Bolt light attacks 20204001 and 20205001–4 and counter 20205401 use 0.1s. Red Q stores two sequential uses. Addled Mind stores three independent uses and its charge refunds restore one at a time. Flamelash 20502003 uses 5s.                                                                               |
| Thundercry, Stormbreaker and Unfettered | Predator's Shield 20401101 (12s), Storm Roar 20103101 (20s), Burn and Bury 20702002 (12s). Piercing Dart charge and cast share 20702101 (1s). Dart hits can reduce Soul Sweep by 0.5s at most once per 0.5s.                                                                                                  |
| Other shared uses                       | Emerald Barrier stores two sequential uses including misses. Reveldrift stores two uses. Peakfall and Castlink selectors spend their selected base or Jadeflush clock (10s and 2s). Harmony Song resets all three Ripple branches through the Jadebreaker group.                                              |

The charge count alone does not specify the recharge algorithm or grant
conditions. Retain existing recovery and reset rules unless the corresponding
talent, buff or action establishes a change. The following mappings require
separate review.

- General's Bane 20801101 has one use every 12s. The miss follow-up,
  Slash and Stab (20801102–4) each have a separate 2s cooldown.
  Q2 requires a miss and cannot substitute for another opener.
- Mo QQ keeps the saved `PhalanxbaneQ` ID. The parent is Soul Burning
  (20402101, priority 2, 15s cooldown). Only segment 0, Total Annihilation
  (20402103), has priority 3. Its 0.2s cooldown is local to the follow-up.
  Each input pays ping. Global HD/v2 `a88da978` Normal and Grey allow
  higher-priority interrupts in PRE. Timeline 75 enters MOVEPOST at 0.666s.
  Immediate QQ assumes no additional input delay. The held Supreme branch
  and its later Endurance drain are outside this route.
  In PvE timeline 129 checks Iron Guard (200153) on release and refreshes
  it on the Soul branch. Timelines 131/132 recover at 0.7s. Their C1 markers
  are 0.310754856s (base) and 0.23939795133333333s (Soul) from Q2.
  Keep trigger slot 0, damage slot 1 and the saved `segment:0:0` hit key.
  The guarded pair retains the existing 0.913s contact estimate from Q2.
  Global's 0.450909091s request is a launch marker. A conditional second
  request at 1s does not establish another guaranteed pair.
  When a cast gains priority in a later segment, the simulator uses full
  recovery for an invalid adjacent interrupt into or out of that cast.
  The editor retains the authored cutoff and flags the invalid transition.
- Blade of Heaven's Wrath, Fourfold Inquiry and Emerald Dewtouch reuse
  one priority source across combo stages. Only the opener starts the
  exported timer. Separate continuation cooldowns are unverified.
- No direct normal cooldown rows were found for Deflect 23727001,
  Virtuous Enthroned 20901007–9, Infernal lights 20501002–4 or Second
  Track Slash timing sources 20202006 and 20202111.

### Kite skill cooldowns and DH finisher

Heavenwill Declared uses cast-start distance for its hit times and recovery.
The timing resolver accepts the same numeric `segment` thresholds as other
dynamic values. Without a resolved distance the editor uses the initial 1 m
branch, retaining the existing close-range interrupt choices.

Global Normal `AL.skill.shoujia` 20901101 selects timeline 117 below 7.5 m
(hits at 0.403 and 0.471 s, move-post at 0.625 s) and timeline 116 otherwise
(0.909 and 0.985 s, move-post at 12/11 s, graph 27). Graph 13 admits tracking
strictly below 20 m on entry. For clip 398359 the destination is 1 m short
of the target through the 949 ms animation marker at 1.1× playback.
At 20 m or farther the raw male track continues without reacquiring the
target, travelling about 14.6 m by recovery. The aligned contact model uses
a conservative forward reach of 1.85 m for the moving hand and 3 m for
the second sphere (colliders 453794 and 453795), plus the target radius.
These are stationary-target estimates from Global data and the Android
controller, pending live PC verification.

The simulator casts from the authored position. For game auto-approach,
model the walk explicitly before Q1. Beyond 18 m the client requests a
move to 17.99 m before retrying against a Sword Trial dummy. An immediate
23.2 m cast misses both hits and leaves about 8.6 m for the next input.

All Under Justice (20901108, Global clip 257208) checks each strike against
the separation reached on its own damage frame. The aligned forward intervals
are 0.8–3 m for C1–C3 and 1.2–4 m for C4, from the Scene Root cylinders.
The simulator adds target radius and the in-combat contact margin separately.
The final strike can connect after the opening strikes miss. A cast from
13.42 m misses all four strikes even after the forward movement.

December 11 Global Normal supplies level-100 Celestial Mandate row
`20901102100`. Its four opening hits each use a weight of 0.15 and its final
hit uses 0.4. Snaring Lash and Righteous Reign share the 0.3333 Falcon Pursuit
ratio and the non-player target correction. The raw Qi Damage Rate is 0.40
for Celestial Mandate and 0.65 for the three Vile Condemned numerical variants.
The simulator takes Qi and Exhausted timing from authored encounter events.

Normal skill-export cooldowns are authored on the castable records:
Heavenwill Declared (Q1) 15 seconds, Celestial Mandate (Q2) 2 seconds,
All Under Justice 6 seconds, Sky Grasped 18 seconds, and Snaring Lash
15 seconds. Q1 owns the main gauntlet Q cooldown; Q2's short follow-up
cooldown is independent, so Q1 does not block its continuation.
Snaring Lash and its Cancel variant share the `SnaringLash` cooldown group.
Ordinary light/heavy attacks and Wicked Defiance have zero exported cooldown;
Vile Condemned End retains its existing resettable 18-second effect marker.

Calibrate Dummy 1 Min with Fully Relayed Min and dummy attacks off.
Use Fully Relayed Min Dodge for Dummy 1 Min Dodge and Fully Relayed Max Dodge for
Dummy 1 Min IV Dodge DH. Enable dummy attacks for both Dodge rotations.
All three use BT19, Simmering Fish Slices, Fire-Poison, Wraithstrike,
40 ms ping and Distance Evaluation.

For each finite rotation, verify four enhanced Ends and both post-recovery
crossings (99.99% and 59.99%). Place the first post-recovery Qi event 1 ms
after the triggering DOT tick.

For IV Dodge DH, verify three enhanced Ends and a second Qi ramp through
39.99%. Start Dragon Head before exhaustion and cancel it into the second
End at contact during exhaustion. Save the third End for after recovery.
Time the opening Ghostly Steps Umbra so it is ready again before the
53.5 s attack.

### Kite combo stage indicators

Heavenwill uses separate hidden `HeavenwillLightCombo` and
`HeavenwillHeavyCombo` next-stage indicators. Applications replace the count
at cast start. The editor checks the action's cue independently using
`data/skill-combo.json`. The separate A4 fast-A5 marker still selects that
animation after ordinary A4.

The normal skill export's six-stage Righteous Reign sequence advances A1–A5
to A2–A6; its description and explicit action shortcut loop A6 back to A2,
including the Cancel variant. Virtuous Enthroned's source stages
20901006/7/8/9 map to the persisted H1/H2/H3 IDs and the added H4 ID:
H1/H2 select A3, H3/H4 select A5, H1–H3 select the next heavy, and H4 clears
the heavy indicator. Existing persisted heavy IDs retain their meaning.

All Under Justice selects A5 unconditionally. Soaring High T1 enables the
Wicked Defiance and Celestial Mandate A5 shortcuts, confirmed by Inner Way
601 tier-one text and buff 10260120. The selecting Q2 action is 20901102;
the normal tooltip's reference to 20901101 is not an additional Q1 shortcut.
Shortcut selection does not apply A4's animation marker, so A5 retains its
ordinary timing unless that separate marker is already present.

### Wind combo windows

Infernal Twinblades uses Flamelash as its Heavy and Calamity's Greed as its
Special. The Special spends 30 Endurance. In Global a88da978,
`AL.skill.shuangdao` 20502002 timeline 48 opens Greed Bane - Pursuit at
0.300s, replaces it with Greed Bane - Soul at 0.900s and clears slot 5 at
1.380s. Use the early interrupt for Pursuit. Soul's two hits use the Normal
layer 1 route. Its second hit reduces Addled Mind's cooldown by three seconds.

Soul (20502005, Normal layer 1, timeline 40, graph 10) grants one Perfect
Dodge at +0.002s at default speed in Sword Trial training (scene 24029,
space 123). The `attackResponse.automatic` event delivers the same rewards as
a successful dodge without requiring a hit or granting an avoidance window.
The other graph branches check Tianji and space 162. Only the confirmed
Sword Trial dummy target is mapped here. Pursuit has no such trigger.

Ordinary Infernal light attacks track the next stage in hidden `InfernalLightCombo`:
A1 sets 2 for 0.794s, A2 sets 3 for 0.797s, A3 sets 4 for 1.059s, and A4 clears it.
Blade of Heaven's Wrath uses separate hidden `InfernalFlamelashCombo`: FA1 sets 2
for 0.571s, FA2 sets 3 for 0.750s, FA3 sets 4 for 1.000s, FA4 sets 5 for 1.100s,
and FA5 clears it. Each cast replaces the previous count at cast start, including
attacks interrupted at startup, a hit or a combo cue. The editor admits the next stage once its
cue opens and before its close. Ordinary or Perfect Dodge retains an existing
cue for three seconds from the preceding cut. A Blade of Heaven's Wrath cast
also requires Flamelash at its own start.

Wind presets use a single light skill per stage. Legacy Rodent, Combo and
Cancel IDs migrate to numeric interrupt times on that skill. A cut at zero
launches the coordinated Rodent when eligible. The Combo shortcuts select
the opening of the input window, rounded up to milliseconds: A1/A2/A3 at
0.230/0.230/0.260s and FA1/FA2/FA3/FA4 at 0.186/0.260/0.217/0.260s.
Only actions at or before that boundary survive; later blade hits and their
Hellfire gains are omitted. Only the last attack before Dodge may
use Combo. COMBO_START selects the next stage. Equal-priority light attacks must wait for MOVEPOST, including FA1 → FA2 at 0.357s after both FA1 hits. FA5 ends the chain and has no Combo variant.

Ordinary Infernal A1–A4 can cancel into Flamelash after their final hit. Their
final-hit cuts retain every hit, Hellfire gain, and combo-state action at
times 0.339/0.343/0.419/0.167s respectively. A startup cut instead forgoes blade damage when Hellfire is already full.

### Wind and No Dodge rotations

Both 40ms presets use Drunken Poet into Deflect twice. Regular Wind drinks
before the first charge and again at 24.623s. No Dodge drinks after the first
charge and again at 33.723s. Cancel Dragon's Breath with Defense on its first
hit. Intoxicated covers all six breaths in regular Wind and four in No Dodge.
After the opening Bladebound Thread and Deflect, regular Wind adds A1
and A2 Rodent. Allow 40 ms for A2 Rodent before Ghostly Steps Umbra.
No Dodge goes straight to Ghostly Steps Umbra. Both follow with A1 Rodent,
Calamity’s Greed and Greed Bane - Soul. Regular Wind then uses A1 and
interrupts A2 after its first hit at 0.242s to enter Flamelash.
Soul triggers Perfect Dodge automatically 0.002s into
the cast. Neither preset inserts Perfect Dodge directly.

Regular Wind uses Dodge against six Sword Trial dummy attacks from 5.5s
through 35.5s at six-second intervals, then again at 53.5s. Three Soul casts
supplement these responses. Breaking Point activates on the opening Soul,
the attacks at 17.5s and 35.5s, and the closing Soul. Take the FA4 combo window at 0.260s to dodge the 23.5s attack. After the final Soul, cancel A1 directly into Flamelash at 0.339s. Use FA1, FA2 and FA3 Rodent before dodging at 53.5s. Use the FA1 combo
window before the 29.5s attack and resume at FA2. During the third Flamelash,
cancel FA1 into the fifth Dragon's Breath on its first hit at 0.104s.
After the sixth breath, 0.2s of Defense lets the last Soul clear Breaking
Point's 15s cooldown.

No Dodge disables dummy attacks and uses no Dodge inputs. Five Greed and
Soul pairs trigger five Perfect Dodges. Pairs one, two, four and five
activate Breaking Point. The third refreshes Ghostly Step's damage buff
during cooldown. Wait 40ms after the first Flamelash and hold Defense for
0.2s after the second breath to space the first two activations. Refresh Bladebound Thread
before the third breath, then use A1 and A2 Rodent into Flamelash.
In the second Flamelash, cancel FA1 into Flute
after its first hit and continue from the full FA5 into FA3. Drink after the
last FA5 of this window. In the third window, use FA1 before
Rampage and refresh Bladebound Thread. This keeps the final Rodents
inside Rodent Hunt. Cancel FA1 on its first hit into the fourth breath.

Both presets start all four Flamelashes at 80 Hellfire and let the form
expire naturally. After the last World to Sword, regular Wind interrupts
FA3 after its sixth hit with Bursting Nine. No Dodge follows FA3 with
FA4 Rodent into Bursting Nine. Both volleys land at 1 m before Battle End.

### Might encounter alignment

Defense normally holds for at least 0.2s. With `editableCastTime.defense`, the next
sequential skill's `interruptPriority.canCancelDefense` allows any entered hold
down to zero regardless of ordinary priority. Copy the flag from the Global
export's `priorities` or `additionalCombat` definitions for the incoming action.
Timed events do not interrupt this pairing. A Delay does.

Entering ordinary ground Defense uses the separate Global `skill_to_defence`
transition. The priority of 20301011 does not govern guard entry. In PvE,
PRE, MOVEPOST and POST allow guard. MOVEPRE blocks it. The PvP branch
also excludes PRE. Mark PRE windows with `pveOnly: true` for Dummy and Boss
targets. Player targets use only untagged windows. Split a continuous
PRE-to-POST window at the transition so Player can guard from POST.
Set `defenseWindows: false`
for a carrier with `forbit_break_by_defence = 1`, even in PRE.
Otherwise record verified intervals as `[from, until)` on the unscaled
action clock, with the zero-based segment for composite casts. Use the
Global a88da978 Normal AL.skill NodeGraph SkillState nodes and their
Timeline graph keys for the executing animation. Do not combine alternate
clips. Missing windows confer no permission. Explicit point allowances
for Defense such as Flute startup cover individual PvE routes. Guard eligibility
does not itself retain delayed hits or change recovery.

Instant Drink models guard immediately after the opening Intoxicated
application. Drink enters MOVEPRE at 0.505s and POST at 0.626s. The first
four Poet strikes have no MOVEPRE interval. Strike five starts in MOVEPRE
and cannot be guarded at contact. Stonebreaker Cleave
admits Defense at the 0.5s first hit and the 0.788s Quake; Full cast ends at the
1.090909091s Normal recovery boundary.

Both Might presets guard the dummy attack pairs at 5.5, 17.5, 29.5, 41.5
and 53.5 seconds at 40 ms ping. Approach during setup so both Avalanche
sweeps connect. Allow Cleave to recover before charging another Avalanche.

Global Dummy 1 Min walks toward 1 m for 1.3 s after canceling Drifting Lanterns.
The opening Avalanche starts at 2.476 m. Guard Lantern shots one, four
and five at 0.690, 5.541 and 7.057 s. The fourth shares the first dummy
guard. Use Dragon’s Breath after Serene Breeze and before guarding, then use two
Poet strikes for Combustion Explosions. The last Avalanche lands at 59.500 s.

Global Dummy 1 Min IV approaches for 0.74 s and continues moving during Flute
of the Tides. Deflect before the first Avalanche at 1.136 m. Spear Dodges
at 23.415 and 35.408 s trigger Perfect Dodge on the next dummy attacks.
World to Sword separates the guard after Cleave's Quake from the next
charge. Block the Lantern splash at 41.618 s with the fourth dummy pair.
The final hit lands at 59.500 s.

Calibrate with BT19 Might Fully Relayed Max, Simmering Fish Slices,
Wraithstrike, Fire-Poison and default global debuffs. Record 99.99%, 59.99%,
39.99%, 29.99% and 0% in each cycle. Attach both breaks to the triggering
attacks so simultaneous procs see Exhausted. Finite breaks on Avalanche at
19.576901 and 51.847379 s. IV breaks on Cleave at 19.721438 s and Avalanche
at 51.738083 s. Other timed events follow their hits by 1 ms.

CN and Global’s CN 2026-12-11 preview share both rotations and their fixed
BT26 Qi events. Both variants use the 1.3 s approach. Chain Avalanche into
Cleave at the 2.85 s second sweep where marked. This saves recovery while
keeping both hits. Guard the extra pair at 11.5 s to fund a fourth Avalanche
between the 5.5 and 17.5 s guards. Finite uses Flute after Serene Breeze.
IV uses Flute before Drifting Lanterns and triggers Perfect Dodge with
the spear at 35.5 and 47.5 s. Both recast Lanterns. Avalanche breaks Qi
at 20.516 s. The second break comes from Cleave at 52.991 s for finite
and Avalanche at 52.286 s for IV. Guard the 53.5 s pair between Cleaves,
then fit two more Avalanches for 18 total. The final Quake lands at 59.7 s.

### Golden Body precombat shield

Golden Body uses its exported 0.65-second Full cast in the presets and applies
the shared Shield effect 0.5 seconds after cast start. Its upgraded
shield lasts ten seconds (eight base plus two from Defense Boost), extended to
twelve seconds with four-piece Formbend, with the
exported twenty-second cooldown. The delayed application survives cast completion
through the existing timed-action mechanism. This entry models shield presence
for Rain Whisper; shield absorption, defensive bonuses, healing on expiry, and
Vitality cost are not modeled yet.

Jade's 30-second IV preset opens with Golden Body before Fan Q and walks
to 3.75 m before the first Umbrella Q. The first Q damage anchors battle.
The second UF cancels into Deflect before Fan Q refreshes Jadebreak.

Overlapping defensive response windows award success only to the most recently
started active response. One incoming attack cannot award both a canceled dodge
and the following Soaring Spin. Avoidance remains active for the whole window,
but ordinary dodge rewards occur at most once per response; paired incoming hits
do not fall back to an older overlapping window after the newest one succeeds.
Offensive skill windows never grant rewards without an incoming attack. Explicit
Perfect Dodge / successful-deflect rows retain their existing no-attack fallback.

Perfect Dodge uses the same weapon-dependent recovery as ordinary Dodge:
0.4s for Spear, Sword, Umbrella, Rope Dart, Heng Blade and Gauntlets; 0.5s for
Fan; 0.7s for Mo Blade; 0.3s for grounded Dual Blades. Older saved and imported
Perfect Dodge Cancel steps load as Perfect Dodge with its normal recovery.
Both Dodge and Perfect Dodge use the first 0.2s (0.25s for Gauntlets)
of the cast for attack detection and auto-alignment. The scheduler targets
a window ending 0.1s after the incoming attack, independently of the remaining
recovery. Only ordinary Dodge requires an incoming attack to award success.

For the modeled grounded Dual Blades route, Dodge and Perfect Dodge set
`attackResponse.successRecovery` to 0.1s. A successful response replaces the
still-active dodge's recovery end with success time plus 0.1s, without a cap at
the original recovery. It can shorten or extend the cast, but does not change
the defensive window or duplicate rewards. An already-canceled dodge does not
rewind a subsequent action.

Gauntlets' separate response animation is deliberately deferred. The reported
response recovery is approximately 0.4167s from accepted response start (about
0.5667s after dodge start for an immediate response to a 0.15s success). Its
acceptance and overlap with existing timing are not modeled; adding it may
double-count recovery. At the user's request, retain the current Gauntlet
timing while Kite's rotation checks continue to pass.

For Kite Dodge, use ordinary Dodge at the 5.5 s, 23.5 s and 53.5 s attacks.
For IV Dodge DH, use ordinary Dodge for all five selected attacks.
Mixed Strength omits the
redundant Perfect Dodge Cancel before Soaring Spin, which handles the 11.5s
attack itself.

### Jade one-minute rotation continuity

Measure the following with BT19 Fire-Poison and Wraithstrike at 40 ms.
The counts include projectiles that land while Exhausted is active.
Grounded and Hybrid reach a second break just before Battle End.

| Preset              | UF casts | Breaks (s)     | UF shots during exhaustion | Total UF shots |
| ------------------- | -------: | -------------- | -------------------------: | -------------: |
| Grounded            |        7 | 24.057, 54.648 |                         58 |            151 |
| Hybrid              |        5 | 24.057, 56.393 |                         51 |            120 |
| Flying              |        3 | 25.219         |                         21 |             66 |
| Three Rounds (30 s) |        3 | 20.714         |                         36 |             75 |

Flying holds Spring Away for 10 seconds three times, firing 60 projectiles
per channel. The second flight starts during exhaustion. Grounded uses
partial refills on UF two, three and seven. Hybrid uses partial refills on
UF one and three.

### Jade source-review boundaries

UF projectiles and both Forsaken Fame variants use the existing damage-action
`npcDamageScale` for their separate NPC target corrections, respectively 1.15 and
1.45. These multiply the complete physical and attribute hit, including flat
bonuses, rather than adding to Category 1. Player skips both corrections.

Forsaken Fame carries `JadebreakProjectile`, qualifying for Jadebreak without
qualifying for Combo's distinct `Ballistic` filter. Jadebreak grants 30% for
projectiles and another 10% for projectile or pursuit hits against bosses.
The user confirmed source condition `[12,3]` as the boss condition and confirmed
that it passes on all supported targets, including practice dummies. Consequently
both branches apply to eligible hits in the current encounter model. The 40%
remains an additive Category 1 bonus, separate from the NPC target multiplier.

The 2026-11-02 datamine review (external repository,
`reports/jade-combat-audit-review.html`) establishes replacement tiers for
Combo and ordinary Star Reacher. Their base rules are excluded when the
upgraded tier is selected; shared effect-definition arrays remain additive.
Star Reacher has separate target-Airborne and Lingering Bone states; airborne
states suppress Lingering Bone grants until expiry. Player flight or distance
does not imply an Airborne target. The existing one-second grant cooldown and
damage-listener dispatch remain model assumptions pending consumer validation.

UF selects additional shots against the volley-start target state using existing
`resolveAt: "skillStart"` requirements: grounded Bone at +0.15 seconds, or
airborne at +0.1/+0.2 seconds. These are nominal request offsets; the alternative
+0.083-second middle-shot route is not selected without its source discriminator.
Each damage event independently refunds Blossoms during exhaustion. The existing
volley-start Bone refresh and drain selection remain unchanged pending evidence.

Blossom Barrage T4 includes Spring Away and UF projectiles; only the exhausted
Combo extension has the 0.5-second cooldown. Target effects represent the local
player's marks in the current single-player PvE model (the source active-space
restriction); multiplayer ownership and arbitrary space selection are not modeled.
Umbrella Q capacity is one without Barrage, two at T0–T5, three at T6.

The generated Jade combat audit is a historical pre-correction report at its
recorded commit, not a live view of these definitions. Golden Body shield survival,
projectile contact clocks, and dodge policies retain the qualifications in the
external review.

The Jade 30-second IV opener cancels Flute with Deflect before Ghostly Step;
Ghostly Step is not a legal Flute cancel. Battle start remains the first Umbrella
Q hit. Golden Body precedes Flute. The opening Fan Q misses, then a 0.7 s
approach restores the 3.75 m starting distance for Umbrella Q. The second
UF cancels into Deflect. Jadebreak expires at 12.629 s and Fan Q refreshes
it at 13.014 s. Only Smolder, Divinecraft Fire and the refresh cast itself
hit in that interval. None benefits from Jadebreak. Extending Jadebreak
through the gap leaves every damage result unchanged.
The second Golden Body shields Smolder, the late Poet hits and Dragon Head.
Golden Body finishes at 0.65 seconds. Switch to Fan and use Emerald Barrier
to interrupt Poet on its 0.4439 s hit. Use one more Poet hit so Dragon Head
connects at 29.557 s before exhaustion ends at 29.896 s.

Shield survival against incoming damage remains a model assumption.

After the middle five-hit Poet cancel and Deflect, a one-hit Poet fills the
space before ordinary Dodge. At the preset's 40ms ping, Dodge begins around
17.49s and still catches the 17.5s attack, granting Mystery DMG Boost for the
following Umbrella Q. A 0.025s approach after Dodge puts the third UF within its cancel
window. At 40 ms ping all four perfect dodges land.

The 30-second IV preset uses full Forsaken Fame followed by Soaring Spin,
without Serene Breeze. Forsaken Fame's normal 0.44-second recovery replaces the
removed filler's timing and preserves perfect dodges at 5.5, 11.5, 17.5 and
23.5 seconds at the preset's 40ms ping. This keeps the third Unfading Flower
window and shielded Dragon Head impact inside the 30-second cutoff.

### Grounded Jade refill and exhaustion sequence

Vernal Umbrella's frequent-projectile armor attunement has one canonical key,
`vernalProjectile280304Boost`, named "Vernal Umbrella - Frequent Projectile DMG Boost".
Official IDs 280304 and 280305 both import into that key. The retired
`vernalProjectile280305Boost` key migrates in saved gear, attunement sheets,
overrides, and character profiles; old and new totals are added when both exist.
This removes the duplicate choice from attunement stats and priority charts
without dropping stored bonuses.

Colorful Phoenix [35 Blossoms] ends at the user-confirmed 0.63-second cancel,
retaining its first two damage hits and all resource grants through that time.
The name describes the refill requirement: the accepted four-Blossom pulses
actually grant 36 before the cap. It omits the third hit and its resource grant
at 0.7442s. The existing two-hit variant still ends at 0.53s and grants 32.

Grounded starts at 3 m so Fan Q misses naturally and grants Jadebreak
and Windrider. The caster walks toward 3.75 m for 0.57 s. The Forsaken Fame
hit starts the clock. World to Sword connects the cancel to Umbrella Q.
Heavy, the 35-Blossom Colorful Phoenix cancel and another Umbrella Q fill
the first Flower to 100 Blossoms.

The seven Flowers open with approximately 100, 56, 61, 100, 100, 100 and
60 Blossoms. The fourth Flower lands 37 shots during the first exhaustion
window. The seventh lands 21 during the second. A 50 ms delay after
the fourth Flower's Deflect keeps the second break clear of a simultaneous
Solid Foundation Strike. Fixed Qi markers follow each automatic crossing
by 0.15 ms. The final Moon Shatter Spring hit lands at 59.739 s and the
last Flower projectile at 59.998 s.

Forsaken Fame [Cancel] ends at its 1.19-second damage hit, retaining Lingering
Bone and the 10-Endurance grant at that same timestamp. It saves 0.44 seconds
over the full cast. Its immediate follow-up must be Deflect or another skill
that is neither Forsaken Fame (including its cancel variant) nor an Umbrella
skill. As with the other cancel variants, this is an authored-sequence contract
checked for presets; the editor does not enforce follow-up selection.

See [Jade one-minute rotation continuity](#jade-one-minute-rotation-continuity) for calibration totals.

### Draught audit follow-up

The 7 November source review is tracked in [draught-audit-followup.md](draught-audit-followup.md).
All non-player profiles, including all dummies, count as bosses for
Draught's exhausted-target proc, as confirmed by the user. The existing generic
Dummy selection is preserved. `DraughtExhaustedTrigger` represents source tag
1125 on Peakfall and Castlink contacts; it is independent of Inebriate-enhanced
eligibility. Successful Deflect responses grant 5 Binge through a separate
one-second talent-trigger cooldown without a Carouse condition. Ordinary Deflect
can trigger this reward on an incoming hit. Quick Drink's unmarked-gain semantics and
Drunkslay's Eonpour-refresh lifecycle remain provisional.

## Bellstrike Bolt preview

### November 26 Global export

The Global export `2026-11-26_02-33-02-122_+0000-xgBtPW` supplies the display
names Trialedge Spear, Peakwane Spear, and their authored skills. Runtime IDs
and saved selections retain their existing keys. Inner Way IDs 751–754 and 83
now have Global source text. Their Solo Level 17–25 T2 amounts match the
existing runtime tables. The exported cumulative character talent totals at
142 points match the existing Solo Level 19 entry in `data/system.json`.

Sacred Sunderpoint's Clear Law and Noble Path use `buff_passive_data` rows
4040101–2 and 4040111–2. The Global T1 and T3 text confirms that the base and
non-player rows add together. NPC damage therefore receives 20% for an ordinary
cross-VC buff and 30% for Pierce during Lethal. The Pierce rows are 4040131–2
and 4040141–2. The bonus remains in the existing HP-damage category.

The Global Frostgleam name uses the saved `HanMang` set key. Shadecrest (set 86) uses the exported level-scaled two-piece Physical Defense bonus. On the
Bolt pair, its four-piece bonus adds 5% direct incoming damage reduction.
A Dual-Weapon cast adds another 10% for five seconds on a shared 20-second
cooldown through the existing set and buff mechanisms.

Use each export route's hit and recovery evidence independently. The latest
export preserves Cyclone Waltz's hit clocks but omits its full-channel end and
interrupt values. It does not resolve the selector for Castlink's additional
0.810-second route. The previously curated clocks remain the runtime evidence.

### Original preview evidence

Bolt (霆 in Chinese) follows Umbra with a Preview badge. It is selectable and
restorable without Dev mode. Its martial arts are 決獄懸鋒槍
(`jueyuXuanfengSpear`) and 撥山取月槍 (`boshanQuyueSpear`), both Bellstrike spears.
The source-backed combat records and remaining gaps are described below. The
default rotation is `bolt-dummy-1-min`. Legacy universal weapon lists expand to include these IDs;
existing path-specific lists remain unchanged.

The public preview has a non-relayed Full Max Build graduate alongside the
default Fully Relayed Max Build. It uses the same affix choices at ordinary
maximum rolls, with the same Inner Ways, 寒芒 selection, and attunements.

The available weapon sets are Jadeware, Hawkwing, and 寒芒 (`HanMang`). The
8 November export's set 85 has a Maximum Physical Attack two-piece bonus:
77.8 at Solo Level 17 and 90.6 at levels 18–19. The four-piece selection retains
the two-piece bonus and adds the same-weapon damage and VC/proc Affinity Damage bonus.

Eligible Inner Ways are 神斷青鋒, 浮梁一夜, 明非通判, 歲星竊桃 (CN source IDs
751–754), and 月湧方圓 (83). Names and retained source-tier text use Traditional
Chinese. All five implement their unconditional T2/T5 bonuses through `rawStat`:

| Inner Way           | T2                                 | T5                         |
| ------------------- | ---------------------------------- | -------------------------- |
| 神斷青鋒 / 月湧方圓 | Solo Level Maximum Physical Attack | 2.3% Direct Affinity each  |
| 浮梁一夜            | Solo Level Affinity                | 5.2% Affinity Damage Bonus |
| 明非通判            | Solo Level Min/Max Physical Attack | 2.5% Physical Damage Bonus |
| 歲星竊桃            | Solo Level Min/Max Void Attack     | 6 Formless Penetration     |

Additional combat tiers use the effect and outcome-state mechanisms described below. Export `soloLevelValues.levels` uses level
minus one; runtime tables prepend the unused zero slot. The first source curve
is used, matching the supported Solo Levels. Source:
`local/datamine/2026-11-08_18-13-14-875_+0000-RWiW0j/wwm-inner-way-normal.json`
and `wwm-item-sets.json` in the same export. The Romanized IDs are stable
identifiers, not proposed English translations.

`bolt-fully-relayed` derives from Splendor's Fully Relayed Max build, with both
weapons changed to spears, Art of Sword replaced by Art of Spear, and the
armor attunements changed to 懸鋒取月·輕重擊派生增傷. Each armor piece
contributes 6% at gear tier 96 and 7% at tier 100 (CN affixes 279501/289501).
The `BoltVCSeries` attunement match admits both spears’ light/heavy VC, including
鋒銳 variants, plus 載戈 and 鳴戈, regardless of the wielded spear. Q and Special
do not inherit it. `BoltVC` remains the primary-cast marker for resource and
cross-VC triggers; proc hits are `VariedCombo`/`BoltVCSeries` without becoming
additional primary casts.
All five CN PvE attunements are exposed in attunement stats: 懸鋒取月’s
light/heavy derivatives plus each spear’s 武學技 and 特殊技 bonuses. The latter
four match their native martial-art tag and skill category; blue Q’s damage
responses/follow-ups share its 武學技 attunement. Their caps are 5%/6%/7% per
piece at gear tiers 91/96/100. The Fully Relayed preset retains the four VC rolls.
The exact CN pool joins are retained in the export’s `wwm-attunements-cn.json`.
Presets may omit attunements, as player gear already can; present values are validated.
The four Bolt presets use 月湧方圓 / 神斷青鋒 / 浮梁一夜 / Insightful Strike at T6.
Their weapon set variants use Frostgleam or Hawkwing at four pieces.
Bitter Seasons is available under Experimental.
The bracer uses a full Power affix at each gear tier in place of its extra Affinity roll. With the
currently implemented bonuses, no sheet overrides, and the ordinary progression
profile, effective affinity reaches the 40% cap at breakthroughs 17–19. T5 adds 4.6 percentage points of Direct Affinity
on top. These are sheet values; combat-only Direct Affinity increases resolve per hit.

### Bolt combat implementation

The 40 ms Sword Trial Dummy preset starts 16 m away so Red Tab misses. Golden Edict unlocks
Rainhush Verdict, which misses and primes Clear Law without gaining Spear Momentum.
The opening Golden Edict explicitly misses because its reach at 16 m is
not modeled. Subsequent casts use normal hit resolution.
Cut Dragonheart Rush at 0.522259 s into Deflect, then use Red Tab and
a full Drifting Lanterns. The first Blue VC hit starts the 60-second fight.
The opener assumes the dummy preserves Clear Law on first contact. Do not
assume the same on a dungeon boss.

Movement uses the December 14 Global geometry archive and the local
damage clocks below. Blue VC (20205201, normal and enhanced) approaches
1.5 m in the locked 3 to under 6 m branch and stays in front. Enhanced
blue rechecks at 0.85 s. Direct Onslaught (20204110) passes through by
2.4 m below 4.5 m and aims for 1.5 m in front from 4.5 to under 8 m.
Red VC (20204201) initially targets 2 m from 3 to under 4.5 m. Its
finisher aims 3 m past a target within 8 m, or 4 m past one within 10 m
when enhanced. Enhanced red faces the dummy again and starts a return
dash with a 3 m far-side destination. The cast can end before it gets there.

The red paths align the C4 and C5 clip markers to the calculator's
respective contact clocks. The paths interpolate sampled root travel
between controller decisions. The 1 m near-side stops, corrected distances,
and finite-cylinder reach envelopes are estimates. The game export supplies
branches, offsets and animation tracks, without native collision resolution.
The dummy's radius is added once. Hit checks gate the corresponding 載戈
and ordinary 槍勢 grants. The initial enhanced spend remains on a miss.

On Global, cast Ghostly Step – Umbra at 4.480 s. After an 80 ms delay, Dodge at
4.600 s and again at 8.020 s. The first and third automatic Lantern arrows
trigger Perfect Dodge at 4.752 and 8.152 s. The dummy does not attack.
Cut Blue Tab at 0.2225593975 s into Deflect. Cast Lanterns again at
45.723 s and cancel at 1.234783 s. All ten arrows land. The fourth
Ming Ge lands at 59.519 s and Fire ticks independently at 59.862 s.

The [fixed Qi events](#fixed-qi-thresholds-for-rotation-evaluation) use BT19
Fully Relayed Hawkwing, Voidrot, Fire-Poison and default global debuffs.

| Depletion | 99.99% | 59.99% | 39.99% | 29.99% | Exhausted |
| --------- | ------ | ------ | ------ | ------ | --------- |
| First     | 0.000  | 9.636  | 13.125 | 13.140 | 21.462    |
| Second    | 32.000 | 42.776 | 50.954 | 53.193 | 58.994    |

Global’s CN 2026-12-11 preview shares the CN Bolt casts and fixed Qi events.
CN BT26 uses Fully Relayed Frostgleam, Voidrot and Fire-Poison. Cast Flute
of the Tides after the first Lanterns and cancel with Deflect before the
opening Blue VC. The two setup casts spend all 100 Vitality. Skip the Global
dodge setup. The dummy enters exhaustion at 25.184 s. Red Q after the
second Ming Ge refills Spear Momentum during that window. After recovery,
Qi crosses 29.99% at 55.165 s without a second break. All ten Lanterns
arrows land. Follow the fourth Ming Ge at 57.147 s with Red Q, Blue VC,
Deflect and Blue Special. The last hit lands at 59.843 s.

Animation/contact clocks remain `audit-provisional` in the export.

槍勢 uses `SpearMomentum`, base initial 2 and cap 6. 浮梁一夜 T0 supplies an
unconditional `initialResourceBonus` of 2, giving the specified opening 4.
The shared timeline applies these bonuses once at initialization, before clamps
and the resource ledger snapshot. At 6, the next VC enters 鋒銳; T6 spends 1 per
VC, otherwise 1.5. The enhanced last hit resolves before ending the mode.
浮梁一夜 T1 restores 2 on exit. 王行 grants 1 per ordinary VC instead of 0.5;
the supported talent extends it to 24 seconds. 神斷青鋒 T4 refills on red Q or
blue Special against an exhausted boss, outside 鋒銳, once per 60 seconds.
The supplied sequence spends six 槍勢 in each of four windows, with the third
window enabled by the exhausted-target refill. The rotation editor exposes 槍勢.

The source normal CN layer-one level-100 skill coefficients and local clocks
are curated into the two spear maps. Zero-damage VC collision markers are not
extra hits: the ordinary callback damage rows are selected without the separate
240000113 buff's threefold branch. Source:
`local/datamine/2026-11-08_18-13-14-875_+0000-RWiW0j/wwm-skills-normal-all.json`.
Two saved red-Q uses use the shared sequential cooldown mechanism. Shared VCs
preserve the wielded martial art, so a blue VC after tabbing to red remains a
red-spear combat state. Triggered 載戈 and 鳴戈 have separate damage identities.

Per-rank CN raw attribute conversions and supported-rank talents are registered
from the same export. 明法/重道, 通判's deterministic T4 VC/proc stacks,
竊桃, 泉威, and 鋒銳 effects use the shared effect pipeline. 寒芒 4 retains the
2-piece attack and adds the same-weapon damage and VC/proc Affinity Damage bonus.

月湧方圓 uses the refreshed export's native `procTiming`: in sampled fights,
潮湧 first fires one second after its carrier is applied and keeps its clock on
refresh. Expected calculations opt into `periodic.expectedTickAlignment: "battle"`,
sharing the existing Weeping Blood/Poison approximation: 潮湧 runs on whole battle
seconds with its actual active probability. Applications wait for the next strictly
later boundary. Buff stacks, application-relative expiry, inactive probability and
conditional burst counters remain tracked; the timer does not force full uptime. 洪波萬仞
is additional damage, admitted by a direct non-proc hit while 月引 and at least
four pre-hit 暗潮 stacks exist; the permanent marker is applied before the burst.
It does not replace the first periodic tick. Ten real 潮湧 contacts remove the
60-second repeat counter before emitting another burst. The initial burst does
not reset that counter. Its PvE bonus scales with effective Affinity, capped at 30%.
月相, 月引's capped extensions/current-HP cost, 暗潮 and 潮信 recovery remain
linked in one outcome distribution. The expected model opts 月引's direct-hit
extension rule into `expectedRefresh`: active duration gains `2 × P(Affinity)`
seconds per qualifying hit, capped at 15 seconds remaining. Activation stays
probabilistic, and sparse/low-Affinity sequences can still lose the buff.
The T1 `expectedStackPromotion` policy sums each inactive 月相 stack count's
probability (zero through four). Totals strictly below 1e-5 transfer upward;
four stacks convert into 月引 with the normal weighted 5% current-HP cost.
Probabilities are retained, conditional follow-ups finish before promotion,
and sampled fights keep native stack and extension behavior. Five-stack
conversion is automatic once full; the Affinity gate belongs to stack gain. Effects resolve before each hit; ordered
operations resolve afterward. Same-contact listener ordering is a nominal model:
the initial burst and active-月引 checks explicitly read pre-hit state rather than
assuming an unconditional fifth-stack timestamp. No DPS snapshot has been accepted.

Selectable skills carry capitalized rotation labels in `shortName` (Blue VC,
Red Q, Blue Special and Tab to Blue), retaining their Traditional Chinese names. Shared red
basic-chain stages without exported cast identities and the unactivated first-light
C3 collision are not fabricated. Published clocks still carry the source's
`audit-provisional` qualification.

明非通判's Affinity-triggered stacks opt into `outcomeStack: true`. Numeric
self-stack buffs reuse Hawkwing's stack/expiry transitions and the shared damage
calculator's full expected-effect distributions. Guaranteed T4 applications are
merged with chance applications instead of counting the observed stacks twice.
Damage is evaluated per stack state, including states on opposite sides of the
penetration/resistance breakpoint. Tiny merged states retain weighted stack
effects. Legacy outcome mechanics do not opt into this adapter.

The [9 November Bolt combat audit](bolt-combat-audit.md) records the source
joins, corrections, and model boundaries. 泉威 supplies 8% channel damage
generally and another 6% to the VC series with 浮梁一夜 T3. 載戈's per-stack
鳴戈 bonus joins Category 1. 月湧方圓's T6 PvE bonus instead joins the
CN target-correction bracket (`targetCorrectionBonus`), separate from
Category 1 and 鋒銳's `baseDMGBonus` ratio. 通判's T6 series penetration includes 載戈/鳴戈.
The spear talents use complete 100/125 Maximum Physical Attack thresholds;
blue's live channel bonus applies during 鋒銳 or to 鳴戈 itself. Lower-rank
caps and 王行/Abrasion-immunity upgrade boundaries follow the exported ranks.

Bolt's buff/debuff tooltips have brief English descriptions in their definition
records, with Traditional Chinese translations in the canonical CSV. They
list granted bonuses through the existing localized tooltip path, without
acquisition conditions or proc timing. 通判 uses the requested concise base
summary; its higher-tier penetration still resolves from the effect rules.

鳴戈's once-per-鋒銳 marker omits `duration` to persist until the next mode
entry explicitly clears it. Ordinary effect duration `-1` is an expiry in the
past, not the outcome machine's separate infinite-duration convention. A
detonation consumes all 載戈 stacks after its damage snapshot. Tab and natural
mode-end routes share that same marker, including comparisons without 神斷青鋒.

## Umbra global support toggle

The global **Soul-Shaken + Shattered Stone (Umbra)** control retains the persisted
`soulShaken` key. Enabling it initializes permanent maximum-stack Soul-Shaken and
single-stack Shattered Stone together. The global Shattered Stone selection
averages its `defenseBonus: -0.05` over 10/12 uptime, reducing target Physical
Defense by 4.166666…% for all attackers. Sweep All applies Shattered Stone on its Spring Surge and River Flow hit (including
Empowered River Flow), after damage resolves. The single-stack debuff lasts 10
seconds and refreshes on reapplication. Water Drop does not apply it. A global
Shattered Stone selection resumes when the rotation-applied debuff expires.

### Serene Breeze weapon timing

Serene Breeze uses the measured MOVEPOST interrupt as its cast duration and the
hit marker for damage and Turnaround application. Cast-start timing modifiers
snapshot the active weapon: Spear 0.315/0.452s, Sword 0.342/0.475s, Fan
0.403/0.412s, Dual Blades 0.400/0.721s, Mo Blade 0.351/0.475s, Umbrella
0.350/0.721s, Rope Dart 0.351/0.475s, Heng Blade and Gauntlets 0.342/0.721s
(hit/cast). An active Umbrella with UnfadingFlowerMode or
EchoesOfAThousandPlants uses the sword-animation branch, 0.342/0.475s.
POST and full action end are recovery markers beyond the chosen interrupt.
The cast duration and action hit times each switch directly on `currentWeapon`.
One segmented modifier selects the buff-dependent umbrella sword-animation branch,
shifting its hit by -0.008s and its cast duration by -0.246s.

### Level-100 consumable scripts

Waveborn (230022) and Clearfall (230023) use the Global layer-0 records and
icons in `local/datamine/waveborn-clearfall/`. Their 30-minute timers start at
the rotation's battle anchor. Every three seconds, current self HP above 50%
adds one stack, HP below 50% removes one, and exactly 50% leaves stacks intact.
Waveborn grants 1% Critical DMG per stack and Clearfall grants 1% Affinity DMG
per stack. Both cap at ten stacks and clear at timer expiry.

Voidsky (230019), Soullink (230020), and Purewrath (230021) use the Global
layer-0 records in `local/datamine/2026-11-13_22-03-37-422_+0000-ObxwZA/`:
`wwm-consumables-script.json`, `buff.json`, and `buff_passive_data.json`.
Voidsky/Soullink apply buffs 109588/109589 after damage, at most once per
60 seconds. Each stack grants 3.5% Critical/Affinity DMG; stacking refreshes the
120-second duration and caps at three stacks. The triggering hit is unbuffed.
Purewrath's passive 1095911 counts each 120 Vitality spent and applies 109590:
4% Mystic damage per stack, up to three, with the same refreshed duration.
The hidden counter preserves spending remainders across casts and buff expiry.
Its tooltip's 30-minute cooldown is not implemented: neither its Global owner
buff nor its spending passive defines one; 1800 seconds is the consumable lifetime.
Vitality spending events use the same full cost as the existing consumption
ledger, including with an empty or unlimited meter. The shared finite-Vitality
DPS adjustment remains separate. These scripts rebuild comparison timelines.

December 11 Global Lite snapshot `a88da978` supplies Clarity (230048),
Honed-Blade (230049), and Dusting (230050). Select the Script on the
character sheet and insert **Use Medicine** from the rotation editor's
Actions group. The skill requires missing HP at cast start (`requiresMissingHP`).
At full HP the timeline skips the cast without spending time or cooldown,
healing, or activating the Script. Normal skill `57001001` has priority 2 and a one-second
cooldown. Timeline 28 uses the item at 0.797 seconds and opens recovery at
1.371 seconds. Fever-Clear Powder (item 203012, buff 300034) heals for 26%
of Max HP plus 60,000 HP at item use. The Script passives listen for
`skill_class_end` (trigger 108, class 61). The full cast ends at 1.623
seconds and can trigger the Script up to three times per battle. Existing
timestamped medicine events preserve the chosen Script activation time.
Clarity and Honed-Blade use the Critical and Affinity damage bonuses from
buffs 109816 and 109817. Dusting uses buff 109818's 10.1-second lifetime
and ten one-second Vitality ticks. Its bonus requires the Mystic skill tag.
Setup comparison rebuilds the timeline for all three choices.

Script and Divinecraft selector icons are copied from the named PNGs in
`local/datamine/2026-11-17_01-57-44-942_+0000-jLQVtC/image/script/`.
Scorching Flame and Cinder Ash map to Fire-Water and Fire-Poison; Deep Pool
and Vast Ocean map to Water-Fire and Water-Poison; Viper's Fire and Condensed
Malice map to Poison-Fire and Poison-Water. Fire uses the plain Fire Oil icon.

## Stonesplit Ascent (CN fd03a960)

Path 16 (裂石·霄) uses 蒼江忽渺 (20802, Heng Blade) and 九衢龍見 (21101,
Panlong Staff). The Preview path opens without Dev mode and defaults to a fully relayed
Max build with Morale Chant. Both dummy presets use that build. The tank route opens at 3 m
and enables auto attacks. Max builds use 流火, Min builds use
Etherwrath, and all four builds leave the armor set empty.
All builds use Art of Panlong Staff DMG Boost alongside the Heng Blade
bonus. Max builds move the staff's Critical roll to the chestpiece in
place of Min Physical Attack. Min builds use Max Stonesplit Attack
instead of Power on the six non-weapon pieces.
All four armor pieces take 九衢蒼江·蓄力技增傷 at
the tier maximum. The normal layer of wwm-attunements.json gives 488
for charged damage, 489–490 for staff Martial Art and Special damage,
and 491–492 for the equivalent Heng Blade skills. The combined name
suggests 488 covers both arts despite listing only 21101 in wuxue.
This preview applies it to Ascent hits tagged Charged.

The dummy routes assume 滄溟兩生 is equipped. Each 上青霄 entry grants
one 伏鯨 (2090030, cap three). A T6 蒼龍未旦 extension grants another
through 102801504 without starting a new window. The opening charge and six
counters give seven entries. Four counters use dummy attacks and two use
automatic Drifting Lanterns self-hits at 14.510 and 44.596 s within 3 m.
流火墜野 extends the window during each exhaustion at 22.959 and 53.124 s.

CN and Global’s CN preview share both Ascent rotations and their fixed BT26 Qi events.
For CN BT26, both routes cast 臨流撫刃 at 11 m and approach to 3 m.
The tank approach takes 1.7 s.
The tank route uses Ghostly Steps – Umbra after the 11.5 s dodge so the
41.5 s dodge still boosts 滄溟兩生. World to Sword cancels the second
finisher at 44.340 s to allow 兼山定勢 before the Lantern arrow.
The first 40% Qi crossing is attached to the fourth arrow of the first
Lanterns cast so it resolves before the simultaneous Morale Chant proc.
The three finishers hit at 21.058, 44.340 and 59.497 s.

CN non-tank opens with Drifting Lanterns, 臨流撫刃 and Flute. After Deflect,
approach over 2.155 s so 莫鑑流沫 lands just before the first Flute ripple.
Use 兼山定勢 at 0.396 and 40.052 s to parry the first arrow from each
Lanterns cast. Keep ordinary Deflect cancels clear of the other arrows.
Bank 50 龍威 with the second parry. After 亂雲渡野 and Deflect,
move to 7.04 m over 0.85 s before casting Flute with exactly 50 Vitality.
Cancel four 雨當誅雲 casts
at 0.86 s each so the final 滄溟兩生 retains four 覆澤 stacks.
The finishers hit at 30.732 and 59.909 s.

Both Global Current routes cast 臨流撫刃 at 12 m. Its 10 m attack misses, but T6 大澤生雲 grants 覆澤 on cast. Walk to 3 m over 2 s. Both routes apply 迷津 with 莫鑑流沫 before the first 上青霄 entry and extend it through charged hits. Each reserves 100 Vitality for two Drifting Lanterns casts.
The tank route starts combat on 馳波投梭 and cancels 莫鑑流沫 at 0.815 s. Cancel 輕舟渡浦 with Ghostly Steps – Umbra, then use a second 馳波投梭 to reach 100 龍威 and open 上青霄 with 連山出雲. Cancel it at 0.38 s with staff Deflect, then cancel 蟄龍存身 at 1.234 s into the first parry. Spending 40 Vitality early leaves time to recover before the second Lanterns cast. At the first Drifting Lanterns MOVEPOST (1.234783 s), use staff 連山出雲 for 0.2 s and Deflect before switching to Heng Blade. Leave the second Lanterns cast at full recovery. Switch to staff for Serene Breeze immediately after the second finisher hits.
The three finishers land at 21.058, 43.026 and 59.959 s with four 覆澤
stacks each. The tank route omits Flute. Qi breaks at 21.058 and
46.852 s. Fixed markers follow the triggering hit by 0.15 ms. Morale Chant
on the second finisher therefore reads pre-crossing Qi in the saved route,
where automatic Qi updates before that proc.

Dummy 1 Min non-tank enters combat at 3 m with finite Vitality and dummy attacks off.
Cancel 兼山定勢 with Heng Blade Deflect after the first hit and use 亂雲渡野 to complete the opening gauge. Take 莫鑑流沫 through 0.815 s. Parry the first automatic arrow from each Drifting Lanterns cast at 10.276 and 40.276 s. After 馳波投梭, use two 連山出雲 casts with a Heng Blade Deflect between them. Cancel the second at 0.731 s into 兼山定勢 at 39.943 s. The second
parry stores 40 龍威 earned from 雨當誅雲, 馳波投梭 and 連山出雲. On expiry, combine the
refund and another 5 from 連山出雲 with 50 from 亂雲渡野 and 10 from 輕舟渡浦 to re-enter 上青霄.
Five entries and one 流火墜野 extension fund two 滄溟兩生 hits with four 覆澤
stacks each. Switch to Heng Blade before the first Lanterns cast. At 1.234783 s use 輕舟渡浦 through 0.846 s and Deflect. Wait for the second Lanterns cooldown, then cancel at 1.217391 s with staff Deflect before switching to Heng Blade. Take 輕舟渡浦 through 0.58 s and Deflect. Use staff Serene Breeze between 輕舟渡浦 and 馳波投梭 before the first Qi break at 26.211 s. Enter 上青霄 with a 0.35 s 輕舟渡浦, then cancel two 雨當誅雲 casts at 0.86 s each with Deflect. The first finisher lands at 30.703 s. Save Flute for the final finisher. Cancel the last three 雨當誅雲 casts at 0.86 s with staff Serene Breeze, Heng Blade Deflect and Flute respectively. The second finisher breaks Qi at 59.786 s.

20802207 graphs 1 and 3 spend three charges on cast and return them on
a miss. Preview models the net cost at the hit. Damage and 覆澤 consumption
require all three charges. Edited routes must still alternate enhanced
連山出雲 and 蟄龍存身 under 801 T0
between resets.

The CN item-set export (site/public-site/data/cn-item-sets.json, 流火)
gives maximum physical attack at two pieces. Four pieces retain this bonus
and add 5% HP damage to charged skills and their derived attacks. In combat,
casting a different charged skill within 10 seconds grants 3% to all attack
types for 8 seconds, stacking twice. The set shares the previous-charge
markers with 破重羈 and works without that Inner Way. Derived attacks get
the damage bonus without changing the tracked charge.

The source is the sibling export/ascent-cn. Decode JSON with integer-preserving
parsing (Python json) and resolve decimal strings against locale keys. Use only
ordinary layer 0 for this model. Keep layer 1 and __grey variants separate.
records.json supplies kongfu_up_rank, passive_skills and xinfa 801–804.
combat.json supplies resource costs, skill text, calcpoint and level 100
skill_numerical_config. All 156 unique linked hit IDs resolve in base calcpoint.
This includes alternate branches and non-damage markers. A contact multiplies
the four numerical channels by jm_numerial_ratio. Use the referenced numerical
skill even when it differs from the action. For example, 21101106 uses 21101105.
The non-player bracket comes from text_msg. The model uses the shared Stonesplit
gear scale, matching Solo Level tables for T2, and established talent slopes
for power and maximum Stonesplit. These are inferred where the export gives
the threshold without a coefficient. The staff uses Heng Blade gear progression
as a template with its own art bonus.

Match combat-actions.json nodes to timings.json tracks by action, graph and
timeline. The staff light chain in text_msg 4420101 and the AL rows goes
21101001, 02, 03, 05. No direct row or graph reference supports inserting 21101004. 21101096 is get-up and lacks its own AL row. Neither contributes
damage here. Timeline 62 supplies the first six 千山火發 attacks. Its seventh
contact is estimated. Timeline 23 gives 臨流撫刃 at 0.6 seconds. Bone collisions
lack sampled geometry. Remaining contacts, charge holds, cast ends, projectile
flight, chain windows and uninterrupted multi-hit counts are estimates from
state markers, collision nodes and descriptions. For 馳波投梭 each of the two
contacts includes its delayed attack at +0.066 s. Range uses skill_damage_max_range.
Movement stays stationary without translation data, including actions whose
graphs enable movement. For Ascent casts with interruptPriority, CN base skills
skill_breakdown_priority and skill_interrupt_highpriority [1, 2, 3] allow the
shared higher-priority rule at modeled action times. Deflect can follow a
charged hit or a resource gain. This does not establish Defense windows,
walking windows or whether an interrupted chain retains its follow-up in game.

DragonMight models resource 176. Simulations start at 50 龍威 and zero 伏鯨,
using the 50% reset value from CN combat_resource_config row 346. The raw
default is zero. Whether dummy entry always triggers a reset is unconfirmed.
A full 100 points enables
上青霄 on the next charge. The paired route uses 7.5 seconds (21101001 graph
23, branch 20802). For the staff talent (AscentParry1 or AscentParry2), use
the multiplayer dungeon branch for dummies and bosses. This is the preview
mapping for check_tianji_dungeon in 21101101 graphs 1 and 8. It changes the
cooldown from 15 to 9 seconds. Players keep the ordinary cooldown.
The tank route parries dummy attacks at 5.5, 23.5, 35.5 and 53.5 s.
Cast Drifting Lanterns after the first and fourth counters and stay
within 3 m for the first automatic arrow of each cast. These self-hits
supply the other two parries in simulation. In-game behavior is unconfirmed.
After the first Lanterns, cancel 雨當誅雲 at 0.86 s with staff Serene Breeze, then cancel 連山出雲 with the 11.5 s dodge.
Umbra also covers the 17.5 and 29.5 s dodges and expires before 47.5 s.
After the last dodge, follow the two interrupted 雨當誅雲 casts with
a full 連山出雲 into 流火墜野. After the final counter, interrupt 雨當誅雲 at 0.86 s and 連山出雲 at 0.2 s.
Cancel with Deflect and start 滄溟兩生 at 57.459 s.

Timeline 188 starts graph 8 at cast time. SpaceTypeBranch 88
runs AttackDetect 84 immediately for 0.366 s in dungeons. Otherwise
node 86 delays AttackDetect 85 by 0.150 s for a 0.216 s window. The
attackResponseLead modifier advances the opening and preserves the end.
Successful 彈反 prevents damage and triggers 逐星退月 at 0.466 s instead
of seven ordinary hits. The ordinary reward is 50 Dragon Might. The
dungeon talent fills the gauge 0.1 s after contact and enters 上青霄
0.05 s after the second hit, for eight seconds with the paired weapons.
On a missed parry use 亂雲渡野 for the ordinary follow-up.

At 801 T4, store up to 50 of the previous gauge on dungeon parry
(21101101 graphs 23 and 31). Normal 亂雲渡野 and 逐星退月 store only the
excess over 100 from their 50-point gain (21101102 graphs 11–13).
On natural expiry, passive 20900362 runs wuxue_panlonggun_lwfh to replace
Dragon Might with the stored value and clear storage. The setResource
action copies fromResource after subtracting an optional threshold,
clamped to the destination maximum. An extend action moves only
the expiry actions to the new end. The original application benefits do not repeat.

Changing ping or earlier casts can miss those windows. The editor uses one
`AscentPhysique` branch group across both weapons. Casting 探驪捉影,
滄溟兩生, 斡旋六合, or 赫日行空 locks the other three until the last
cast of the selected skill is removed or replaced. The model does not
enforce loadout replacements, conditional
reuse or 斡維 availability, or the optional two-second duration increase.
赫日行空 models the full spin and throw without solo counters. 潛鱗 and
負岳 are not simulated.
Heavy holds in 20802006 and 21101006 drain 1.5 per 0.1 s in the loop. The
extra 10 after 0.46 s is PvP-only. Preview charge costs are estimates.

The four Inner Way files preserve the base and rank descriptions in Chinese.
801 models 乘雲 and 龍遊 with 20-second durations and the exhaustion
extension. 802 models 覆澤, 迷津 extension and charge bonuses. Consumption
uses the last hit of an uninterrupted cast. 803 starts tracking charges when combat begins. The first in-combat charge establishes the previous skill. A different charge within 10 seconds grants 破重羈 on cast, without requiring a hit. Pre-combat casts neither grant stacks nor seed the sequence. 803 tracks alternating Ascent
charges and the enhanced-state penetration increase, excluding other paths'
special states. 804 models successful defense, deflection and explicit staff
parry stacks and mitigation. Its ten-stack counterattack is absent. Treat
preview DPS as provisional.

## CN server data

CN Vernal Umbrella talent 303502 refunds 5 Blossoms per Unfading Flower projectile hit against an exhausted boss. Passive 30350221 and buff 3035022 (`add_cd=[12,32,...]`) limit the refund to 32 triggers per 12 seconds. The simulator uses a rolling `triggerWindow` in seconds with `maxTriggers`. Each successful trigger frees its slot exactly 12 seconds later. Without a window, the count remains a fight-wide limit.

CN Snowparting Conversion 20801110 has `defence_breakdown_priority=1` in `skills`. It can cancel Defense immediately, preserving the timing of General's Bane and Snowbreak Spring follow-ups.

The CN registry starts from the simulator's shared mechanics and the independently copied December 11 CN tuning. The December 26 CN export `c2517319` supplies the [BT26–27 progression](solo-progression.md). The Normal numerical table at level 100 differs from the December 25 Global export `90bd6be1` for Rainhush Verdict 20204201 (2.16804 before hit weights, flat bonuses 600 and 327), already represented by the CN hit records. In `skill_numerical_config`, Blood Burst 20381 uses a 0.3 Qi rate on CN. Bleeding 20380 stays at 0.2. In `skills`, Unfading Flower 20601103 has a one-second cooldown on release. The Global December preview also includes the Unfading Flower refund limit and Snowparting Defense cancellation described above.

The native tables are evidence for authored records. Unmapped native mechanics, including conditions and passive triggers, require individual reconciliation. The shared definitions are not a certification of full native parity.

CN keeps Player, generic targets and the two practice dummies. Named encounters are unavailable. A stored named encounter resolves through the existing unknown-target fallback. Both selectable CN breakthroughs use Normal training selection 18 in the regenerated December 31 `wwm-boss-hp.json` (`c2207ac0`). Sword Trial uses entity 240000093 with 26,712,947.34 steady HP and Hero's Realm uses 240000094 with 116,642,075. Both retain one second of direct Qi immunity after recovery. The export pairs BT27 with BT26 based on matching attributes. Live HP remains unverified.

The December 26 CN snapshot supplies the DaZeShengYun T2 curve (80202, attribute 1407). CN set 11 grants maximum physical attack and its four-piece damage and healing bonus increases from 8% to 18% as target HP falls. Set 72 applies five seconds of 6% direct damage reduction on self support from Radiant Drum, Rustling and the two Floating Grace variants. The ally recipient’s 2% reduction is outside the single-character damage model.

CN script keys shared with Global retain their saved IDs. CN names for 230022 and 230023 are 沧海帖 and 秋暝帖. Revelry requires HP strictly below 30%. The catalog includes utility, control and multi-target options even when the simulator has no corresponding event. The descriptions mark unsupported effects. Hudong scales directed walking speed and dodge costs. Forced animation displacement is unchanged.

CN walking uses `data/cn/skill-walking.json` from WDM snapshot `fd03a960`. The 24 routes include two parent-derived charge segments (204020021 and 204020022). Direction-only setters do not grant voluntary movement without evidence of translation. Do not import Global play observations into CN. The shared path samples for ten actions retain the original playback and truncation. The three Ripple variants explicitly use no path. Heavy VC models the 2080120603 collider, with no additional collisions inferred for separate attack nodes.

The CN rotation editor distinguishes Controlled (target), Staggered (target hit reaction) and Self Controlled (caster). All three use editable event durations, with three seconds as the default. Native condition 30 reads the hit-reaction state and condition 3 reads the active control buff. These states can overlap, including a forced hit against a controlled avatar. The two Chaos passives 1098101/2 add 6% and 10% independently. Karma reads only stagger. Heartless reduces direct incoming damage by 20% only during self control. Neither Qi exhaustion nor airborne movement establishes either state.

For scripts 230010–012, the existing rotation enemy count represents the enemies hit per attack. At three or more, Nearwatch and Roving Gaze refresh five-second buffs and Yama's Script restores 3% max HP with a five-second cooldown. Physical Resistance is a character stat. It does not rescale the already specified amount of a manual Take Damage event.

Cloudwater (230045) tracks the represented Player target. Staggered and Controlled applications start a six-second window. Keep at least one state active and reapply either within 3.6 seconds to refresh the last notification. The original deadline stays fixed. Losing both states cancels tracking. After a longer gap the next application starts a new window. At the deadline a fresh window transfers ten Qi and resets. Damage alone never refreshes it. CN avatar mode 13 uses a 100-point cap, independent of the caster's SelfQi. Self Qi starts full unless an initial resource value is supplied. Modified PvP caps and ordinary personal Qi expenditure are not modeled.

Coating scripts 230000–002 extend owner buff tags 203, 201 and 202 respectively by five seconds. CN currently assumes uninterrupted Divinecraft uptime, so no duration benefit is applied. The target debuffs 400101 and 400103 retain four- and eight-second lifetimes. The enchant starts on application, not on each hit. Its base lifetime is 30 seconds, with a separate ten-second upgrade. Linked owner bonuses have independent 40-second limits. Script 230005 reduces incoming Tenacity damage by 20% outside PvP. There is no incoming Tenacity depletion in this simulator. It does not reduce HP damage or affect cast interrupts.

CN scripts 230051–230053 apply Critical, Affinity and Mystic bonuses respectively. The existing Take Damage event represents an undefended direct hit and suspends the bonus for two seconds. Avoided hits do not suspend it. The simulator has no separate multiplayer boss basic attack event, so do not enter those as manual Take Damage for these scripts.

CN ships independent copies of the Global builds and rotations. Preserve all gear tiers, casts, start anchors and fixed Qi events when syncing shared presets. Keep the separately tuned Splendor, Umbra, Might and one-minute Strength rotations and their BT26 Qi schedules when syncing Global changes. Follow the [CN search constraints](rotation-search-constraints.md#cn) when updating them.

CN Strength opens Mixed at 16.9 m with a short approach during the wait after Flute, or 17.1 m with infinite Vitality. Both opening Stab hits connect. Finite Mixed closes with two seven-hit Bursting Nine volleys. Mixed IV moves the second Lanterns between two Burning Hearts and lands its final slam at 59.916 s.

All three CN Pure routes use Pure Fully Relayed Min and land 25 Snowbreak Springs. Pure without auto attacks drinks during setup and again at 39.618 s. It fits five Dragon's Breaths without deflecting Lanterns arrows and lands the second hit of each Stab to refresh Fearful Blade and extend Dread.

Pure Dodge and Pure Dodge IV start at 21.9 m. Both Dodge at 23.5, 29.5, 35.5 and 47.5 seconds. Finite Dodge drinks after the third Dodge and fits four Dragon's Breaths. Dodge IV deflects an opening Lanterns arrow to unlock Snowbreak Spring, casts Lanterns again at 39.529 s and also dodges the 41.5-second attack.

Both CN Umbra routes open with Drunken Poet, Drifting Lanterns and Flute, then retreat for 0.9 seconds. The first charged sword starts at 5.275 m so all five opening Sober Sorrow hits connect. Use ordinary Deflect after Flute. On the BT26 dummy at 40 ms, only the third Sweep All lands during Exhausted. This empowered Sweep refreshes Empowered River Flow and Soul-Shaken and refunds another 20 Endurance. Both routes skip Sober Sorrow after that Sweep and use it again after the fourth Sweep.

Both routes break Qi at 26.305 seconds. In 41 BB, cut the second Inner Track Slash after five hits. After the fourth Sweep, use Sober Sorrow, one Sword Special and Flute. Let the final Inner Track Slash finish to recover Endurance for the last five Sword Specials. The last Blood Burst lands at 59.456 seconds and the last Sword Special hit at 59.898 seconds.

In 39 BB DH, use all six hits of Sober Sorrow after the second Sweep, then Sword Special and four hits of Inner Track Slash. Cast Dragon Head after the third Sweep so it hits at 35.378 seconds during Exhausted with Flute and Empowered River Flow active. After the fourth Sweep, use Sober Sorrow before Drifting Lanterns and cut the last Inner Track Slash after five hits. The last Blood Burst lands at 59.961 seconds.
