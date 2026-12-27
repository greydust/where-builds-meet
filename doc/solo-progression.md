# Solo Level 20–27 progression

The selector supports 19–27. Existing 17–19 profiles, gear tiers,
presets, Inner Way bonuses, and martial-art ranks are preserved.

| Solo Level | Equipment | Enhancement | Martial-art rank | Level Precision | Each base attribute | Judgement Resistance |
| ---------- | --------- | ----------- | ---------------- | --------------- | ------------------- | -------------------- |
| 20         | 105       | 80          | 16               | 20.7%           | 192                 | 115%                 |
| 21         | 105       | 85          | 17               | 22.3%           | 208                 | 115%                 |
| 22         | 110       | 90          | 18               | 23.9%           | 224                 | 145%                 |
| 23         | 110       | 95          | 19               | 25.6%           | 242                 | 145%                 |
| 24         | 115       | 100         | 20               | 27.4%           | 262                 | 180%                 |
| 25         | 115       | 105         | 21               | 29.3%           | 282                 | 180%                 |
| 26         | 120       | 110         | 22               | 32.3%           | 304                 | 218%                 |
| 27         | 120       | 115         | 23               | 34.3%           | 328                 | 218%                 |

## CN Breakthroughs 26–27

The December 26 CN export `c2517319` confirms the December 25 profiles.
Use Normal Layer 1 for conflicting player and combat values in
`world_level_info` and `avatar_world_attrs`. Both profiles use the exported
level-100 enemy base with 764 defense and zero physical and attribute
resistances. These are base values pending separate Dummy measurements.
All three target correction divisors are 1.520875.

Sum the eight accumulated slot bonuses in `equip_enhance_data` and
add the HP from `average_enhance_bonus`. The processed Enhancement
lists are empty. Normal character talent unlocks end at 26, so both
levels include all 212 nodes. Rank 22 and 23 cap input attributes at
566 and 608 and grant 85% and 98.4% Bonus Attack respectively.
Tier 120 presets preserve tier 115 layouts and relay quality using
the new catalog's base stats, roll budgets and attunements.

## Source and selection

The November 9, 2026 export is
`2026-11-09_03-40-17-988_+0000-rY5rT3`. Its CN manifest is
`94a090d784fc4f1d5dd479ee818d024d3da0c1e6889f89a236da94cdb28f09d9`;
the Global manifest is
`48ce04bade699fdbea157e4b5bb1b197ba14e421c31595ccb412d0ff029f23e9`.
The export stays under ignored `local/datamine/`; runtime data is in `data/`.

Player bonuses use the Normal Solo profile. Enhancement and Arsenal use
the complete exported Normal values. Character talents prefer the exported
Grey cumulative progression at the same level, then the stored Normal
progression when Grey is absent. Level 25 has a complete Normal talent row;
no lower-level talent fallback is used.

The December 11 Global Lite export `a88da978` confirms the calculator's
Solo 24–25 player bonuses, cumulative Arsenal totals, and Enhancement
100 and 105 totals. Its Global Inner Way T2 curves corroborate the
high-level values checked against the matching in-game Inner Way IDs.

Enemy Physical Defense follows the user-confirmed progression supplied on
9 November 2026: Solo 18–19 use 500, 20–21 use 558, 22–23 use 619, and
25 uses 687. Solo 24 retains the provisional 500-defense Dummy until its
value is confirmed; `enemyProfileSource: "fixedDummy"` records that choice.
Enemy level is 96. Dummy Physical / attribute resistance is 0 / 0 at BT18–19 (黃鐘正響), 20 / 24 at BT20–21 (夾鐘奏雅), and 25 / 30 at BT22–23 (蕤賓疊奏) and BT24–25 (南呂相和). The attribute value applies to each of the four attribute channels.
The user-supplied 687 is not attributed to an exported enemy cap row.
Judgement Resistance uses the selected Solo Level's exported combat profile.
The export has no Solo-24/25 enemy cap row.

## Gear and talents

Tier-115 items come from the export's complete CN catalog. The Global
tier-105/110 downloads omit some fields, weapon families and joins, so
original pinned CN `equip_items`, `equip_affix_config`, `equip_toning_group`,
and `equip_determin_group` tables supply complete 105/110 gear. Normal
records at their highest stored layer are used. The datamine project's item
processor interprets those records; no lower-tier base stats are substituted.

All presets have explicit 105/110/115 inventories. They preserve relative
roll quality, including the existing 0.94 relay multiplier. Relay-only
choices retain the established eligibility model and use the new tier's
original affix budgets. Attunements use their native maxima without the
relay multiplier:

| Tier | Physical Penetration | Formless Penetration | Armor damage attunement |
| ---- | -------------------- | -------------------- | ----------------------- |
| 105  | 14.6                 | 17.4                 | 8%                      |
| 110  | 16.8                 | 20                   | 9.2%                    |
| 115  | 19.4                 | 23                   | 10.6%                   |

CN gear uses separate single-target and area Mystic rolls. New presets
restore the tier-96 choice when legal; otherwise they use the legal Mystic
type for the slot (area on Helmet/Chestpiece, single-target on
Greaves/Bracer). Tier-100 combined Mystic rolls and stored user gear remain
unchanged. These are scaled layouts, not newly optimized builds.

Set and bow/ring values use original CN `suit_affix_config` curves at the
actual equipment tier. At tier 115, 寒芒 supplies 139.6 Maximum Physical
Attack and the Affinity bow/ring supplies 4% Affinity. Existing effect targets
and four-piece behavior are retained; only new-level amounts are added.

Inner Way T2 uses complete same-level exported curves where available.
Original CN `xinfa_uprank_info` tag-2 references join
`xinfa_uprank_world_lv` and `xinfa_uprank_attr_effect` for missing higher
levels. Alternate CN curves are selected, not added together. Missing
Global 24/25 cells are not interpreted as zero or copied from level 19.

Original CN `kongfu_up_rank` rows provide ranks 16–21, their Solo gates,
raw attributes, conversion ladders and Bonus Attack ratio. Existing fixed
specialty effects and the higher-Body/Power choice remain in place.
Rank 21 supplies 176–352 attribute attack, the applicable conversion cap
of 528 input attributes, and 72.5% Bonus Attack enhancement; supported
Bolt no-flat procs receive a separate 5% coefficient enhancement from handler 32250271. Each equipped art
uses one complete rank, not cumulative ranks.

## Verification

Tests exercise stat aggregation, production bundles, conversion-cap changes,
every preset inventory at all six preset tiers, and gear round trips.
Bolt's combat lifecycle is tested at both 19 and 25. Accepted DPS snapshots
are not refreshed by importing progression data.

### CN-only tier 120 sets

The CN server adds the tier 120 two-piece values from `wwm-item-sets.json` in export `c2517319`. Set 95 (拂沙) combines Precision and Critical. Set 96 (照霜) uses Normal layer 1 Critical and Affinity. Set 94 (暝雲) grants physical defense. Its four-piece bonus uses the simulator's direct damage reduction channel and grants two ten-second protection stacks on Ascent parry success. Each direct hit consumes one stack. CN-specific equipment labels use the original Chinese names.

CN Museflow Waist Drum, Vernal Umbrella and Willowbend Fan retain their CN-specific passive effects at ranks 22 and 23. Their stat and attack scaling follows the exported BT26 and BT27 ranks. The Global December preview includes the same Vernal Umbrella ranks 22 and 23 for the Unfading Flower refund. Its other martial art tables retain the older preview values.
