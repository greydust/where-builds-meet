# CN server audit, 2026-12-27

## Follow-up

The tables below record the original audit. The CN overlay now corrects Inner Way 802 and set 11, adds set 72, restores ten skill paths, three explicit stationary records and the missing hitboxes, and lists all 34 scripts. The target picker excludes named CN bosses. See [CN mechanics and scope](skill-data.md#cn-server-data) for simulation limits. Presence of a record does not certify native timing or collider parity.

### WDM follow-up against native snapshot fd03a960

- All 17 actions behind the 24 walking records were recovered. CN uses its own permission table. Charge segments 204020021 and 204020022 inherit their parent route. For Flute, Waltz, Burning Heart and Dart, native direction input alone cannot establish voluntary travel. Global observation overrides and estimated speeds are excluded.
- Collider bindings match the restored action samples. Wicked Defiance uses 2090120101/102, Heavy VC uses 2080120603, Q Stab uses 2080110401/402, and Conversion uses 2080111001. Heavy VC has a graph-dependent cylinder start (±0.1 on X). No reliable regional difference in effective reach has been established. The restored paths and hitboxes reuse authored simulator samples, not a new measurement of CN animation travel.
- Scripts 230003, 230004, 230008 and 230024 now affect supported events. The last has a nine-stack cap. Script 230006 affects Endurance only. The follow-up uses rotation enemy count for 230010–012, separate self control for 230009, and independent target stagger and control for 230046–047. Chaos adds both bonuses when the states overlap. Cloudwater (230045) uses a six-second PvP timer with a 3.6-second freshness check. Coating duration (230000–002) has no impact under continuous uptime. Interruption resistance (230005) reduces incoming Tenacity damage, which the simulator does not track.
- Set 72 uses passive 2030 and buff 109807 for the self variant. For the missing four-piece projections on sets 50, 79, 80 and 85, see the [raw passive comparison](weapon-set-four-piece.md#cn-raw-passive-overrides-fd03a960). Brimflow's extra reduction against incoming critical and affinity hits remains unmodeled.
- The meaning of the region-specific event parameter on Inner Way 752 (102752301) and active layer of 802 passive 28025 remain unresolved. Neither changes the verified T2 stat correction.

## Findings before correction

The CN server has separate saved state and presets, but its combat data is a partial overlay. The clearest preset-impacting error is excess raw crit in all four Stonesplit Ascent builds. The clearest Global carryover is Swaying Heights.

## Confirmed differences

| Area                                 | Runtime                                                                                                                                      | CN evidence and impact                                                                                                                                                                                                                                                                                           |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DaZeShengYun (大泽生云), T2          | `data/innerway/da-ze-sheng-yun.json` is marked CN but gives 17.2% and 18.4% raw crit at BT 26 and 27. No CN override.                        | CN gives 15.6% and 16.6%. The excess is **1.6 and 1.8 percentage points** before effective-rate calculations. All four builds under `data/cn/build/stonesplit-ascent` equip it at T6. See `wwm-inner-way-normal` 802, `xinfa_uprank_info` 80202, world-level mapping 1407 and `xinfa_uprank_attr` 140724/140725. |
| Swaying Heights (岳山倾), two pieces | Both the two- and four-piece options in `data/gear-set.json` add 160.4 **minimum** physical attack at BT 26–27.                              | CN set 11 adds 160.4 **maximum** physical attack. `suit_affix_config` uses stat 16 in CN and 15 in Global. No bundled CN build equips it.                                                                                                                                                                        |
| Swaying Heights, four pieces         | The shared Global rule grants 5–10% damage above 50% target HP, increasing as HP rises.                                                      | CN `wwm-item-sets` 11, passive 4011, buff 107110 describes 8% damage and healing plus 2% below 60% target HP and another 2% per 10 points lower, capped at 10% extra. The same passive ID masks a different rule.                                                                                                |
| Walking                              | `src/calculations/skillMovement.ts` reads all 24 records from `data/skill-walking.json`, explicitly marked Global Lite, manifest `fa420855`. | No CN selection. This establishes provenance only. Compare the individual movement phases before assuming timing changes.                                                                                                                                                                                        |

## Missing coverage

- **Movement and hitboxes.** Whole-record replacement in `src/application/gameData/previews.ts` drops the base movement field on 13 skills. Four also lose action hitboxes. CN `wwm-skill-geometry` reports collider clips for all four, so review the CN action and clip mappings before copying any Global geometry. Check range-sensitive hits and end positions in `src/calculations/rotationTimeline.ts`.
  - Both fields affected are on WickedDefiance (20901201), SnowpartingHeavyVC (20801206), SnowpartingQStab (20801104) and SnowpartingConversion (20801110).
  - Movement alone is missing on SweepAllWaterDrop, SweepAllSpringSurge, SweepAllRiverFlow, RippleJadebreaker, RippleDawnsun, RippleFlourishingNotes, SnowpartingLightCharged, SpringSorrowNormal and SpringSorrowBarrage.
- **Scripts.** The picker has 15 shared and three CN scripts, excluding None. Of 34 in `wwm-consumables-script`, 16 lack a mapped option. These are 230000–230006, 230008–230012, 230024 and 230045–230047. Several depend on control, utility or multiple targets. Assess those conditions separately from single-target DPS. Check the Revelry boundary (app includes exactly 30%, CN text says below) and localized names for 230022/230023 (浪生帖 and 清瀑帖 versus 沧海帖 and 秋暝帖).
- **Sets.** Of 95 exported sets, 35 have categories and 34 map to app options. Armor set 72 (鸣珂) is absent. Its defensive effect may have limited DPS relevance. The other 60 lack categories and are excluded from the missing count. Eleven armor options repeat the two-piece stats at four pieces without a distinct modeled bonus. Review their passives separately.
- **Targets.** `data/cn/boss.json` has separate records, but six HP values match BT 18 (two trial dummies, Rosy-Faced, Yelu Abuli, Wayfarer and Peng). `wwm-boss-hp` supplies BT 18 and 20 only and lacks live HP verification. It cannot validate BT 26–27 HP. Guo Xin and Moongazing Maiden retain Global values without matches in that HP catalog. Peng lacks a Qi block despite an exported 1,200 Qi model. Validate encounter assumptions before enabling it.

## How much is shared?

`src/application/gameData/previews.ts` starts with shared definitions. CN applies `data/cn/combat` independently of Global's optional preview. Of 46 CN combat JSON files, 38 equal their December 11 preview counterparts after JSON parsing. File equality does not imply a defect.

| Definition       | Inherited unchanged | Replaced | Added |
| ---------------- | ------------------: | -------: | ----: |
| Skills           |                 345 |       26 |     4 |
| Buffs            |                 171 |        8 |     8 |
| Debuffs          |                  38 |        5 |     0 |
| Damage over time |                   7 |        0 |     0 |

CN changes 21 tiers across 14 of 69 Inner Ways, three of 26 martial arts and two weapon sets (HanMang and Starweave). `src/application/gameData/setup.ts` and `src/gear.ts` also select CN options. Paths, system bonuses, food, attunements, arsenal, retuning, Divinecraft and much gear configuration still use shared definitions. The 64 populated builds and 35 populated rotations are independent copies, each catalog also having an empty entry. Their existence does not validate every simulated effect.

### Shared values checked successfully

- Normal layer 1 in `wwm-solo-levels-arsenal-layer-1` matches BT 26 and 27 player HP, attack range, defense bonus, all attributes, precision (32.3% and 34.3%), level cap and judgement resistance (2.18).
- All 70 Purple and Gold tier-120 items in supported slots matched the base stats of the 18 app gear definitions across both rarities. Blue gear, bows and archery jade were excluded. This check does not cover affix rolls or weights.
- At BT 26 and 27, 33 of 34 mapped two-piece bonuses matched by stat and amount. Inner Way T2 magnitudes matched for 68 of 69 and parsed T5 magnitudes for all 69. These checks use localized names and explicit set mappings. Numeric agreement does not validate triggers or stat identity.
- AscentJianShan and AscentQianShan inherit 15 and 8 seconds, matching CN skills 21101101 and 21101105 despite Global export values of 12 and 20. Shared records can already contain CN values.

### Remaining validation

1. Recheck the four Ascent builds after correcting crit, then test Swaying Heights across HP thresholds. No DPS deltas were calculated in this audit.
2. Validate CN action timing, geometry, coefficients, exclusivity and tier passives. Of 158 distinct interrupt source IDs, 133 join directly to the 418 processed skill IDs. The catalogs have different granularity. The 37 CN-only processed IDs relative to Global are not a missing-skill count. For example, the app's 30-second Serene Breeze and Drifting Lanterns cooldowns have weapon or tier adjustments documented in [skill data](skill-data.md).
3. Check Global-tagged Inner Ways 83 and 751–754 beyond their static bonuses. Verify shared effect pickers in `src/application/characterComposition.ts` and base skill lookups in `src/application/rotationCatalog.ts` and `src/rotationTransfer.ts` with CN-only imports. These are review targets, without a demonstrated import failure.
4. Validate affixes, attunements, retuning, set passives, boss models and the shared system tables by gameplay meaning. A changed export row alone cannot establish a simulator error.

## Export inventory

Compared local `where-builds-meet/CN/2026-12-26_17-41-43_635241Z-c2517319` (catalog snapshot `fd03a960ec1d04795e420cb9f11eb40c6d3bd5d673409edac2821660de43c78d`) with `Global/2026-12-25_16-24-46_408056Z-90bd6be1`. All 115 catalog tables were scanned, including grey variants. Counts below compare JSON rows by (id, layer) and compare the complete values object for common keys. Localization, metadata and reassigned IDs can inflate differences. This is a source inventory alongside targeted runtime checks, not an exhaustive mechanical validation of every row, binary attachment or live encounter.

| Table                              | CN rows | CN-only keys | Common keys with changed values |
| ---------------------------------- | ------: | -----------: | ------------------------------: |
| `avatar_base_attrs`                |     103 |            1 |                               0 |
| `avatar_base_attrs__grey`          |     102 |            1 |                               0 |
| `avatar_world_attrs`               |      29 |            4 |                               0 |
| `avatar_world_attrs__grey`         |      25 |            4 |                              21 |
| `average_enhance_bonus`            |      23 |            2 |                               0 |
| `average_enhance_bonus__grey`      |      21 |            4 |                               0 |
| `buff`                             |   17068 |         2935 |                            1973 |
| `buff__grey`                       |   15426 |         5403 |                             680 |
| `buff_passive_data`                |    5931 |         1333 |                             100 |
| `buff_passive_data__grey`          |    5099 |         2039 |                             244 |
| `calcpoint`                        |   24769 |         4403 |                             846 |
| `calcpoint__grey`                  |   21585 |         6552 |                            1127 |
| `combat_resource_config`           |     523 |           37 |                               7 |
| `combat_resource_config__grey`     |     514 |          122 |                               9 |
| `common_condition`                 |   16851 |         2347 |                             409 |
| `entity`                           |   94811 |        14081 |                             511 |
| `entity_attr`                      |   29192 |         7049 |                              13 |
| `entity_billboard`                 |   46622 |         7420 |                             263 |
| `entity_combat`                    |    4716 |          449 |                              10 |
| `entity_value`                     |    7233 |         1854 |                             310 |
| `equip_affix_config`               |    7454 |         1518 |                            5936 |
| `equip_affix_config__grey`         |    5936 |         1494 |                            4442 |
| `equip_attr_cols`                  |       1 |            0 |                               1 |
| `equip_attr_cols__grey`            |       1 |            0 |                               1 |
| `equip_box_config`                 |      13 |            1 |                               2 |
| `equip_box_config__grey`           |      12 |            2 |                               1 |
| `equip_box_score_attrs`            |      13 |            1 |                              12 |
| `equip_box_score_attrs__grey`      |      12 |            2 |                              10 |
| `equip_determin_group`             |     530 |           77 |                              78 |
| `equip_determin_group__grey`       |     453 |          143 |                              36 |
| `equip_enhance_data`               |     116 |           31 |                              15 |
| `equip_enhance_data__grey`         |     105 |           20 |                              10 |
| `equip_enhance_limit`              |      14 |            0 |                               0 |
| `equip_enhance_limit__grey`        |      14 |            0 |                               0 |
| `equip_items`                      |    3534 |         1209 |                            1025 |
| `equip_items__grey`                |    2540 |          929 |                            1054 |
| `equip_suit_buffs`                 |      36 |            3 |                               0 |
| `equip_suit_buffs__grey`           |      34 |            6 |                               0 |
| `equip_toning_group`               |     805 |          107 |                              65 |
| `equip_toning_group__grey`         |     698 |          195 |                               1 |
| `equip_toning_liupai_group`        |     799 |          101 |                             185 |
| `equip_toning_liupai_group__grey`  |     698 |          195 |                             150 |
| `formula_base_attrs`               |     441 |           12 |                               0 |
| `formula_base_attrs__grey`         |     435 |           43 |                             179 |
| `jianghu_skill_break_branch`       |      20 |           10 |                               9 |
| `jianghu_skill_break_branch__grey` |      12 |            3 |                               3 |
| `jianghu_skills`                   |     105 |            6 |                              99 |
| `jianghu_skills__grey`             |     102 |           24 |                              78 |
| `jianghu_skills_level`             |     241 |            3 |                               7 |
| `jianghu_skills_level__grey`       |     240 |           24 |                             102 |
| `kongfu`                           |     360 |           58 |                              20 |
| `kongfu__grey`                     |     321 |          207 |                              22 |
| `kongfu_numerical`                 |     330 |           36 |                             157 |
| `kongfu_numerical__grey`           |     294 |           55 |                             232 |
| `kongfu_rank_passive_skills`       |      26 |            2 |                              24 |
| `kongfu_rank_passive_skills__grey` |      24 |            4 |                              20 |
| `kongfu_skills`                    |     122 |           19 |                              52 |
| `kongfu_skills__grey`              |     107 |           48 |                              35 |
| `kongfu_up_rank`                   |     624 |           96 |                               0 |
| `kongfu_up_rank__grey`             |     528 |          168 |                              34 |
| `local_monster_attrs`              |      54 |            4 |                              14 |
| `local_monster_attrs__grey`        |      50 |            8 |                              42 |
| `monster_attr_floor_lv`            |     100 |            0 |                               0 |
| `monster_attr_server_lv`           |     160 |            0 |                               0 |
| `monster_attrs`                    |     135 |            2 |                              39 |
| `monster_attrs__grey`              |     133 |            4 |                             129 |
| `monster_float_lv`                 |       2 |            0 |                               2 |
| `neigong_liupai_data`              |      15 |            1 |                               0 |
| `passive_skill_to_xinfa`           |     424 |           26 |                               0 |
| `passive_skill_to_xinfa__grey`     |     404 |           97 |                              19 |
| `passive_skills`                   |    4788 |          729 |                              10 |
| `passive_skills__grey`             |    4089 |         1348 |                              33 |
| `proto_monsters`                   |     153 |            1 |                               0 |
| `rate_correct_monsters`            |    1059 |            0 |                               0 |
| `reward_fix_stuffs`                |   20129 |         2735 |                             478 |
| `reward_ref_stuffs`                |   33549 |         4314 |                            5881 |
| `reward_world_lv`                  |     140 |            8 |                              56 |
| `rewards`                          |   57008 |         8596 |                           11512 |
| `skill_numerical_config`           |   72294 |         9553 |                            2323 |
| `skill_numerical_config__grey`     |   63845 |        13765 |                            7655 |
| `skill_numerical_map`              |      47 |            5 |                               0 |
| `skill_numerical_map__grey`        |      42 |            6 |                               9 |
| `skills`                           |   17727 |         2197 |                             205 |
| `skills2jianghu`                   |     145 |           14 |                               0 |
| `skills2jianghu__grey`             |     133 |           32 |                               2 |
| `skills__grey`                     |   16394 |         4578 |                             667 |
| `stuff_items`                      |      46 |            4 |                              37 |
| `suit_affix_config`                |      96 |           13 |                              83 |
| `suit_affix_config__grey`          |      89 |           15 |                              74 |
| `suit_affix_data`                  |      96 |           13 |                              83 |
| `suit_affix_data__grey`            |      89 |           15 |                              74 |
| `suit_affix_passive_skills`        |       1 |            0 |                               1 |
| `suit_affix_passive_skills__grey`  |       1 |            0 |                               1 |
| `suit_suffix_change_config`        |       3 |            0 |                               3 |
| `suit_suffix_change_config__grey`  |       3 |            0 |                               2 |
| `talent_node_info`                 |    1884 |          820 |                             392 |
| `talent_node_info__grey`           |    1685 |          414 |                             384 |
| `training_hall_boss`               |       6 |            0 |                               6 |
| `training_hall_boss__grey`         |       6 |            0 |                               6 |
| `world_level_info`                 |      42 |           17 |                               1 |
| `world_level_info__grey`           |      25 |            4 |                              21 |
| `wyqtp_region_info`                |       8 |            1 |                               5 |
| `wyqtp_reward_node_info`           |     293 |           23 |                              55 |
| `xinfa`                            |     174 |           18 |                              65 |
| `xinfa__grey`                      |     162 |           64 |                              39 |
| `xinfa_passive_skills`             |     170 |           14 |                               0 |
| `xinfa_passive_skills__grey`       |     162 |           64 |                               2 |
| `xinfa_uprank_attr`                |    1626 |          138 |                               0 |
| `xinfa_uprank_attr__grey`          |    1488 |          276 |                               0 |
| `xinfa_uprank_attr_effect`         |    1626 |          138 |                               0 |
| `xinfa_uprank_attr_effect__grey`   |    1488 |          276 |                               0 |
| `xinfa_uprank_info`                |     414 |           24 |                               0 |
| `xinfa_uprank_info__grey`          |     390 |           77 |                              10 |
| `xinfa_uprank_world_lv`            |      73 |            0 |                              69 |
| `xinfa_uprank_world_lv__grey`      |      73 |            0 |                              69 |
