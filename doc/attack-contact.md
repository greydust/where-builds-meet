# Attack contact audit

Compared with bfcf8217. Scope includes the shared skill catalog, CN combat replacements and the cn-2026-12-11 preview. The preset comparison below uses the repository's accepted snapshot fixtures. Regional coverage outside those fixtures comes from examining definitions and resolving cast routes. It does not establish live-client parity for every branch.

A separate timeline run used the first snapshot build per nonempty rotation with the CN server selection and again with the Global preview. Both resolved 35 rotations on 13 paths and 267 distinct skill IDs, including interrupts and triggered rows. CN emitted 14,831 damage or replay actions on skill rows and preview emitted 14,821. These include repeated ticks, selected branches such as CastlinkSelect and triggered effects such as Divinecraft Fire. The coverage table below counts authored skill requests only. It excludes generated DOT ticks and actions authored outside the skill catalogs.

## Wind reproduction

Imported Wind IV No Dodge at 9 m with distance evaluation on. Bladebound Thread starts at 8.55974 m and hits at +0.47453 s. The following Deflect starts at 7.18175 m. Thread can connect without bringing the player into melee range. Previously the timeline defaulted to in range for the following unbounded actions. All six Calamity's Greed hits, both Greed Bane – Soul hits and the first uncancelled Infernal Light 1 now miss. Lights 2 and 3 also miss at 6.94 and 5.26 m. The first Dragon's Breath misses at 8.96 m, removing Combustion. Lost Hellfire affects later Flamelash eligibility. Soul still grants its independent perfect dodge.

Against a stationary 0.5 m radius dummy, the six Greed forward limits in metres are approximately 3.272, 3.365, 3.387, 3.377, 3.092 and 2.664. At 3 m five connect. Soul's limits are 2.716 and 2.449. Stock Wind comparisons were unchanged.

## Coverage and interpretation

Count nested damage and replay objects once per authored occurrence, including inline interrupt copies. Numeric references reuse the original object. Merge region records over shared records by skill ID before counting.

| Catalog | Skills | With damage or replay | Requests | Hitbox | Projectile | Flight | Growing ring | Attached or miss sweep | No independent check |
| ------- | -----: | --------------------: | -------: | -----: | ---------: | -----: | -----------: | ---------------------: | -------------------: |
| Shared  |    371 |                   258 |      597 |    408 |          5 |      4 |            3 |                      2 |                  175 |
| CN      |    376 |                   258 |      597 |    408 |          5 |      4 |            3 |                      2 |                  175 |
| Preview |    375 |                   258 |      597 |    408 |          5 |      4 |            3 |                      2 |                  175 |

Across the three source directories, 691 requests include 192 without their own gate. Unchecked occurrences fell by 142 shared, 21 CN and 27 preview. Of these 190, 189 gained checks and one inline Sober Sorrow interrupt now references the checked hit. These counts include regional duplicates.

[Contact tests](../tests/attack-contact.test.ts) enumerate the exceptions by ID and upper bound, including generated interrupt variants. They resolve skillCastDefinitions before counting so repeated shots and partial routes count their actual requests. This catches additional unchecked requests, but cannot validate an existing shape or a substitution within the same allowance. The behavior tests exercise hits, misses, timing, movement, resources, cooldowns, dependent triggers and disabled distance evaluation.

Movement defines the actor's position. A separate collision check determines whether the target overlaps a strike. Hit cancels follow the contact time, subject to an explicit recovery cue where present. An earlier fixed cut can still remove a hit. Grants on simultaneous blades can use independent shapes. Triggered rings start their flight clock on the trigger row. Keep the timeline's permissive default for unmodeled actions. A generic cutoff would also suppress target payouts, inherited hits and distant projectiles.

## Where Datas Mine evidence

Global Lite export 2026-12-11-a88da978, regional Global site build 1afd39d3 and CN build c2517319 (fd03a960). Use the full wwm-skill-geometry.zip for later combo nodes missing in the compact export. Follow the skill graph branch, hitReferences and actions.json to the attack markers, then bindings.json, animations.json and channels/&lt;sha256&gt;.json.gz for the demo_char clip. IDs below are clip IDs unless labeled otherwise.

- Infernal Twinblades, AL.skill.shuangdao 20502002 graph 2 C1–6, 323082 left-slot spheres of radius 1. Pursuit 20502004 uses 323046 and Soul 20502005 uses 250009 (normal layer 1 at 1.5×). Light chain 20501001 uses 172196, 318986, 319043, 319101. The fourth light separates blade rewards. Frenzy chain uses 172293, 319251, 172337, 319528, 319602. Addled Mind uses graph 2 SpaceTypeBranch 47/48 PvE clips 173008 and 173026, signed root interval [0, 1.5]. The PvP branch differs.
- Sober Sorrow 20101101 uses 97639. Sweep All 20101107 uses 169311, 169322, 169333 with matching CN shapes and channels on 190012, 190023, 190034. Inner Track Slash uses 159417, 90422 (matching colliders on 261199), 159679. Both Crisscross Second Track Slash routes use 159800.
- Righteous Reign A1–6 uses 176760, 176796, 176814, 176832, 176868, 176886. Snaring Lash 20703101 graphs 23/25 C1 uses 174923. Combine animated HP_slot_fx_0 with timed root cylinders spanning 0–2, 3–5.5, 5.5–8 and 8–11.2 m as sampled intervals. Graphs 29/33 use 327903 foot contacts for C2/C3. Falcon dispatch depends on opening contact. Keep the fixed 365 ms cut distinct from the hit cancel.
- Bolt Blue charged 314500, Q follow-up 170507, Tab 98271, lights 306563, 168752, 168776, 168798 and heavies 240742, 168837, 168859. Red Q 170319, special 484871, light 170141 and heavy 170252. Riven Reveldrift 323492 and Heroes Blood Inebriate 323638. Nightwick 334424 and 257869. Burning Heart normal and fast slams 247442 and 247506.
- Dragon's Breath and Smolder 2300032 use 23800, 23822, 23844, 7915. Yaksha uses 25047. Snowparting light charged release uses 175793 C1–4 at +0.650 s with hand and root on C4. CN 197272 starts the hand at +0.1 instead of −0.1.
- Regional VagrantSwordShootThree 20201006 graph 3 BulletAttack 63/67/70 matches the shared wave and its corresponding boosts, with open bounds (−1.2, 17.8). Preview whole-record replacements also need the matching CN movement and checks for HeavyVC, QStab, Conversion and Wicked Defiance including its bonus.
- Wings AL.skill.wulinggu 21001105 graph 12 Jadebreaker group 51 reference 11 radius 7.5. Dawnsun graphs 14 and 36 distinguish 4 and 7.5 from ally selections. Enhanced Jadebreaker graph 24 CreateGrowingRing 405–407 (CN 398–400) starts at radius 4 with inner radius 0, speed 40 m/s, cap 10 m and lifetime 0.15 s. Use the existing 30 ms clock per Where Datas Mine notes/lingbo-and-luoxiu-clocks.md.

### Projection limits

Use unit-scale unblended female poses. Interpolate positions linearly and rotations by normalized shortest-path quaternion interpolation. Compose parent scales and rotations, subtract root displacement and apply simulator movement once. For Nightwick Primepick use char_female.skeleton HP_slot_a_R relative to Bip001 R Hand. Align clip duration × TimePer to the pose and DurPer adjusted for playback to the window, preserving action phase offsets. Sample at most 1.5 ms apart and thin continuous edges to about 0.004 m tolerance at sampled points.

Project onto the facing axis against a same-height 0–2.4 m target axis. Use horizontal cylinder support excluding fully separated heights and sphere distance for spheres or zero-length cylinders. Partial vertical clipping, blends, alternate rigs and off-axis targets remain approximations. For signed projections remove the reference dummy's 0.5 m expansion before runtime target expansion. Other radii can differ near the boundary. Sampled intervals include their endpoints.

Greed, Pursuit, Soul and Breath use per-hit pose envelopes at existing markers, so their times do not measure first overlap within a tick. Breath and Smolder use the normal 23800 pose for shared zq_gd cylinders. Variant attachment tracks and intoxicated playback remain uncertain. Bolt Blue Q follow-up merges lateral sphere coverage into the primary interval. Red special uses the two matched markers, leaving alternate C2 at 0.575 s unresolved.

### Remaining exceptions

The grouped unchecked map in the contact tests is the complete per-route list. Separate these cases when extending coverage.

- Target damage such as Blood Burst, Combustion and Smolder explosions, DOT payouts and Sky Gripped replay can inherit a target or a prior hit. Do not recheck current melee range at payout. Rodent has a separate distance condition on FA5 under 12 m.
- Falcons, Anxi soldiers and fields need their own origin or selection. Celestial Mandate 20901102 graph 7 uses a 3 m selection about reference 5. The caster's distance alone cannot resolve it. Flourishing Notes graphs 37/43 also need field placement and target selection.
- Bursting Nine graphs 71–73 expose range 50 and mask 38 without enough evidence for pellet spread and detonation angles. Bubbles, Qi Blade, Unfading Flower, Spring Sorrow, Spring Away, Verdant Gust, Boundless Bloom, End of Gale and Soul Sweep still need projectile or field selection, launch and arrival evidence.
- Ghostly Steps weapon counters, Blue parry and Stonebreaker Quake lack resolved trigger geometry. Stonebreaker Cleave 247339 has competing C1 bindings. Other unresolved branches include Bolt counter and Red charged, Castlink, Dragonquench 4, Drunken Poet, Fourfold Inquiry, Moon Shatter Spring, Phalanxbane, Piercing Dart Sweep, Ribbon charged, Vile and Virtuous Enthroned. These may still hit at implausible distances. Resolve the specific clip, attachment and marker before assigning reach. Neither movement nor skill_damage_max_range proves collision.

## Preset review

The DPS guard compared 205 fixtures. 178 matched and 27 changed across six rotations. Durations were unchanged. No accepted snapshots or preset schedules were edited. Representative timeline observations follow.

- Kite BP variants lose 5.82–6.59% on IV and 16.01–16.96% on the other BP rotation. Lash contact moves from 0.365 s to about 0.374 s at 1 m and 0.399 s at 3.09 m, shifting dummy avoidance and buff windows. IV also misses Smolder at 7 m and Righteous Reign A1 at 2.95 m. The readiness check sees Breaking Point T6 at 59.5 s instead of 53.5 s.
- Bolt loses about 0.41%. Blue Tab connects at about 0.230–0.233 s up close and misses from 3 m. The distant Red Q pre-pull at 16 m also misses.
- Umbra 37 loses about 0.05% and 38 gains about 0.14%. Sober Sorrow's fifth-hit cancel moves from 1.3743 s to 1.395–1.399 s. Inner Track Slash's second component contacts at 0.464 s instead of sharing 0.3904 s. At 2.7 m Sweep All moves from 0.304 to 0.346 s. The last hits at 59.591842 and 59.682164 s exceed the 59.5 s readiness target while still landing before battle end.
- Wings Jadebreaker loses 36.59–36.73%. Ordinary waves miss at 8.12, 8.68, 8.81 and 10 m against a 0.5 m dummy. Enhanced waves travel for 0.12, 0.12 and 0.15 s on the first three, with the second pulse 0.2 s later. The final wave misses at the open 10 m edge.

The isolated burst and Perfect Rhythm tests now move into range for their effect comparisons. Two expiry checks measure from the following cast to accommodate variable contact. The preset readiness checks retain their original deadlines.

| Path / rotation / build / breakthrough                                             |       Accepted DPS |       Computed DPS |    Accepted damage |    Computed damage |
| ---------------------------------------------------------------------------------- | -----------------: | -----------------: | -----------------: | -----------------: |
| `bamboocutKite/dummy-1-min-iv-bp-dh/kite-full-min-bp/19`                           | 101929.90126697496 |  95974.39842759095 |  6115794.076018497 |  5758463.905655456 |
| `bamboocutKite/dummy-1-min-iv-bp-dh/kite-fully-relayed-max-bp/19`                  |  95939.00662845794 |  90069.56391899977 |  5756340.397707475 |  5404173.835139986 |
| `bamboocutKite/dummy-1-min-iv-bp-dh/kite-fully-relayed-max/19`                     |  89037.02421373512 |  83172.52056830292 |  5342221.452824106 |  4990351.234098175 |
| `bamboocutKite/dummy-1-min-iv-bp-dh/kite-fully-relayed-min-bp/19`                  |  98433.32525095287 |  92700.08734840696 |  5905999.515057172 |  5562005.240904417 |
| `bamboocutKite/dummy-1-min-iv-bp-dh/kite-fully-relayed-min/19`                     |  92150.08936336731 |  86125.93576975164 |  5529005.361802038 |  5167556.146185097 |
| `bamboocutKite/kite-dummy-1-min-bp/kite-full-min-bp/19`                            |  83544.08441002191 |  69387.34073059526 |  5012645.064601314 | 4163240.4438357153 |
| `bamboocutKite/kite-dummy-1-min-bp/kite-fully-relayed-max-bp/19`                   |  78340.77994525484 |  65260.89929341031 |   4700446.79671529 | 3915653.9576046183 |
| `bamboocutKite/kite-dummy-1-min-bp/kite-fully-relayed-max/19`                      |  73035.59934762234 |     61344.78790361 |   4382135.96085734 | 3680687.2742165998 |
| `bamboocutKite/kite-dummy-1-min-bp/kite-fully-relayed-min-bp/19`                   |  80853.83392217664 |  67138.78325544359 |  4851230.035330598 |  4028326.995326615 |
| `bamboocutKite/kite-dummy-1-min-bp/kite-fully-relayed-min/19`                      |  75869.44186293603 | 63645.476901317226 |  4552166.511776161 | 3818728.6140790335 |
| `bellstrikeBolt/bolt-dummy-1-min/bolt-full-hawkwing/19`                            | 102960.27145175595 |  102536.5180315031 |  6177616.287105357 |  6152191.081890186 |
| `bellstrikeBolt/bolt-dummy-1-min/bolt-full/19`                                     | 102275.03818147404 | 101855.23370203057 |  6136502.290888443 |  6111314.022121835 |
| `bellstrikeBolt/bolt-dummy-1-min/bolt-fully-relayed-hawkwing/19`                   |  99691.55334759507 |  99282.10634166657 |  5981493.200855704 |  5956926.380499994 |
| `bellstrikeBolt/bolt-dummy-1-min/bolt-fully-relayed/19`                            |  99012.01666730583 |     98606.29737055 |   5940721.00003835 |     5916377.842233 |
| `bellstrikeUmbra/dummy-1-min-37-bb-dh/umbra-full-max-mystic/19`                    | 102887.94244807314 | 102839.63621848781 |  6173276.546884389 |  6170378.173109269 |
| `bellstrikeUmbra/dummy-1-min-37-bb-dh/umbra-full/19`                               | 102227.14238065932 | 102172.07119929441 |   6133628.54283956 |  6130324.271957665 |
| `bellstrikeUmbra/dummy-1-min-37-bb-dh/umbra-fully-relayed-max-mystic/19`           |  99593.42286667816 |  99547.14731164348 |   5975605.37200069 |  5972828.838698609 |
| `bellstrikeUmbra/dummy-1-min-37-bb-dh/umbra-fully-relayed/19`                      |  99066.37948331943 |   99013.1890714568 |  5943982.768999166 |  5940791.344287408 |
| `bellstrikeUmbra/dummy-1-min-38-bb/umbra-full-max-mystic/19`                       | 101136.30481941426 | 101275.13323335256 |  6068178.289164856 |  6076507.994001154 |
| `bellstrikeUmbra/dummy-1-min-38-bb/umbra-full/19`                                  | 101162.49869966011 | 101304.42028379104 |  6069749.921979606 |  6078265.217027462 |
| `bellstrikeUmbra/dummy-1-min-38-bb/umbra-fully-relayed-max-mystic/19`              |  97828.82589633885 |   97963.1689870098 |  5869729.553780331 |  5877790.139220588 |
| `bellstrikeUmbra/dummy-1-min-38-bb/umbra-fully-relayed/19`                         |  98013.49019412843 |  98151.07176608642 |  5880809.411647706 |  5889064.305965185 |
| `silkbindWings/wings-dummy-1-min-jadebreaker/wings-fully-relayed-double-min/19`    |  65054.93708743802 | 41248.512308208374 |  3903296.225246281 | 2474910.7384925024 |
| `silkbindWings/wings-dummy-1-min-jadebreaker/wings-fully-relayed-min-attribute/19` |  64321.47649593617 |  40738.31940339287 | 3859288.5897561703 |  2444299.164203572 |
| `silkbindWings/wings-dummy-1-min-jadebreaker/wings-fully-relayed-min/19`           |  66711.22715173174 | 42209.931222172265 |  4002673.629103904 |  2532595.873330336 |
| `silkbindWings/wings-dummy-1-min-jadebreaker/wings-graduate/19`                    |  69160.11569116768 |   43795.5433291951 | 4149606.9414700605 |  2627732.599751706 |
| `silkbindWings/wings-dummy-1-min-jadebreaker/wings-max/19`                         |   65736.3582232095 |  41598.87549281181 | 3944181.4933925704 | 2495932.5295687085 |
