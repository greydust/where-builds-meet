# Incoming attacks and skill timing

## Evidence and coverage

Global snapshot `78177b4d` in the datamine project's
`site/public/data/skill-timing-raw.json` contains 1,657 NodeGraph rows
across 760 distinct IDs. The scan found 299 Invincible nodes, six
AttackDetect nodes and three TriggerPerfectDodge nodes, including variants
and duplicate layers. The Global HD geometry archive
`extracted/hd/wwm-skill-geometry.zip` adds a second check (413 action IDs).
For reproduction, join each table row's NodeGraph by graphID to Timeline
track keyframes, then trace the timeline's incoming SkillTimeline or
Animation node from SkillRelease. Inspect branch inputs and graph edges.
Discard unreferenced copies. Do not sum mutually exclusive timelines.

The data inventory below counts records including triggered helpers, not
distinct editor buttons. The last column counts records with a matching
sourceSkillId in the first export. A match identifies a candidate carrier.
It does not prove the active branch.

| Skill files                      | Records | With interrupt source ID | Matching graph |
| -------------------------------- | ------: | -----------------------: | -------------: |
| Shared                           |     371 |                      187 |            149 |
| CN combat overrides              |      32 |                       14 |             12 |
| CN December 11 preview overrides |      27 |                       12 |             11 |

Shared timings flow to versions that inherit those records. Global Normal,
Grey and alternate layers do not establish CN behavior. The CN and preview
Ripple overrides explicitly preserve independent beats. A missing action
table, a helper without an ID and an untraced buff grant all remain unknown.

## Action-local seconds

The client's TARGET_FORBID consumer emits E_PERFECT_DODGE for the dodge
tag. Untagged Invincible grants no such reward. The simulator models that
protection for incoming attacks, without claiming immunity to every damage
source. See `notes/dodge-deflect-timings.md` in the datamine project.

| Carrier     | Selected route                                                                                                                        | Window                                       | Result        |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------- |
| 20202006    | Second Track Slash release, graph 73 nodes 201/208, timelines 225/226, graphs 42/69 nodes 135/181. Alternate timelines 202/203 agree. | 0.156–0.414                                  | Perfect Dodge |
| 20303105    | Boreal Sweep common timeline 187 before either animation                                                                              | 0–0.2                                        | Perfect Dodge |
| 20901102    | Celestial Mandate timeline 163                                                                                                        | 0–0.25                                       | Perfect Dodge |
| 20603102    | Cyclone Waltz timeline 74, including 910/912 variants                                                                                 | 0.25–0.45                                    | Perfect Dodge |
| 20603103    | Cyclone Waltz Return timeline 45, including 910/912 variants                                                                          | 0–0.2                                        | Perfect Dodge |
| 20502001    | Addled Mind with Flamelash outside PvP space, timeline 150 graph 31                                                                   | 0–0.5                                        | Perfect Dodge |
| 20801105    | Fleeting Trace timeline 154 graph 61                                                                                                  | 0.73–1.73                                    | Immunity      |
| 20801101/2  | General's Bane graph 1, shared minimum                                                                                                | 0–0.2                                        | Immunity      |
| 209011093/4 | Vile Condemned End release graph 1, both resource variants                                                                            | 0–2.2                                        | Immunity      |
| 20303206    | End of Gale dash timelines 230/233/234/236                                                                                            | 0.2 per dash starting at 0.3, then every 0.4 | Immunity      |
| 20503106    | Hero's Blood – Inebriate, HD timelines 351/354 outside PvP mode                                                                       | 0.772727–2.942727                            | Immunity      |

At default charge, startup and hold take 0.2 and 0.3 seconds. Sword Charged
therefore covers 0.656–0.914 seconds before any input delay. An automatic
Drifting Lanterns splash in range during this interval can trigger Perfect
Dodge without a Dodge input. Crisscross does not restart the window.

## Limits and exclusions

- General's Bane branches on GetKongfu type 1 against 208014. One result
  lasts 0.4 seconds. The simulator lacks that selector, so the extra 0.2
  remains unmodeled. The model uses Player as the PvP proxy for Addled Mind
  and Hero's Blood. The client distinguishes space and mode from target
  type. The alternate Hero's Blood animation starts protection at 0.85.
- Ordinary Deflect's 0.5-second listener is bounded by break cleanup and
  the incoming calcpoint's parry period, difficulty and repeated attempts.
  TakeDamage lacks those inputs. The existing cast-based approximation and
  explicit successful input remain. Bolt Blue Tab 20205110 starts a parry
  listener at 0.745833, after modeled recovery at 0.708333. Persistence
  through the next action is unverified. Blue Q's ff listener, Golden Body's
  detector and the drum cancel detector do not independently prove a
  generic Deflect reward.
- The 20502005 TriggerPerfectDodge branch is a direct grant. Existing
  Emerald Barrier, Colorful Phoenix, Whaledraft, Tipsylay, Soaring Spin and
  Rope Dart backward dodge match the tagged durations. Execution-only
  zhansha branches and unassigned rows such as 20401105 and 20503202
  are excluded from ordinary cast rewards. No coverage claim extends to
  missing CN graphs, unknown route selectors or untraced effect scripts.

## Editor and regional cross-check

The union of selectableRotationSkillGroups over skillCategoryByWeapon
contains 196 distinct IDs in 29 groups. Of these, 174 specify an interrupt
source ID. Across the exports above, cn-yi-timings.json and the geometry
archives under working/cn-asc-stage and working/player810, 154 have a direct
graph match. This counts each ID once even when there are several routes.
The regional archives have different scopes. A Global-only match does not
verify CN or a preview override.

The remaining 42 picker IDs lack a direct join in this scan. Some have
separate evidence such as the ordinary Deflect controller audit.

- DriftingLanternsDetonate, SereneBreeze, Defense, AoRT4Shield, Deflect,
  DeflectSuccessful, SpringAway, PhalanxbaneLight1, RibbonLightChargedVC,
  EndlessCloud, FourfoldInquiry1–4, HiddenSwordCharged and DreamwroughtBubbles.
- Ascent blade and staff light 1–4, heavy 1–4 and Tab, plus AscentQingZhou,
  AscentYuDang, AscentTanLi, AscentYaoLing, AscentLianShan, AscentZheLong,
  AscentWoXuan and AscentHeRi.

CN Ascent 21101101 graph 8 detectors 84/85 dispatch timelines 193/196
on success. Graphs 22/30 reference graph 23. Its untagged Invincible 143
starts 1.6 seconds of immunity at contact. Keep this on AscentParrySuccess
in shared and CN data. It does not extend the parry listener.

CN 20802201 has an untagged two-second window in timeline 128 at +0.083333
after a collision-driven transition. Timeline 124 alone does not prove
the transition or its interrupt lifetime. No unconditional window is modeled.
CN Blue Tab's listener starts at 0.895 seconds. The older innate dodge
report's Scarlet Spin 20603192/3 branches have unresolved startup and do
not establish a window on the editor's 20603202 carrier.
