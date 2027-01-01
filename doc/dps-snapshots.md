# DPS regression snapshots

## Deluge Etherwrath

Both servers use twelve rolls of the selected Physical Attack stat and target
WTS Team DPS. Compare shared gear tiers across both breakthroughs by averaging
their DPS, with bow/ring sets chosen per breakthrough. Rebuild the timeline
for every candidate because changes to healing can change Qi Blade hit counts.

At Global BT19, Max uses Affinity bow/ring, nine Power, two Agility, seven
Critical Rate, three Precision, two Affinity and one Fan Damage roll alongside
the shared boss and mystic bonuses. Min keeps its existing Precision setup and
all four BT19 baselines. Both produce 40 Qi Blade hits in WTS Team.

At tier 120, Max uses Critical bow/ring and Min uses Precision. Min replaces
Fan Damage with Max Formless Attack for higher team DPS at the cost of healing.
The same swap at BT19 drops Min to 38 Qi Blade hits and lowers its DPS.

## Global Deluge Cloudshear

The two fully relayed Cloudshear builds target WTS Team DPS at BT19. Both
reach 80% effective Critical Rate. Max uses Critical bow/ring with seven
Critical Rate and four Agility rolls. Min uses Precision bow/ring with six
Critical Rate and eight Agility rolls. At tiers 105–120 Max trades one Power
roll for Agility. At tiers 105–115 Min trades one Max Silkbind roll for
Critical Rate to stay at the cap. Fixed Qi schedules and Min Etherwrath are unchanged. Retiring Global Min Ivorybloom removes its four BT19 cases without changing any remaining baseline.

| Rotation     | Retired Max Hawkwing | Max Cloudshear | Min Cloudshear |
| ------------ | -------------------: | -------------: | -------------: |
| Regular Fire |               51,284 |         49,087 |         48,084 |
| Smolder      |               57,500 |         55,151 |         54,031 |
| WTS          |               56,880 |         55,939 |         54,769 |
| WTS Team     |               64,576 |         65,202 |         63,887 |

## BT19 Twin Immortals Stew (December 27, 2026)

The approved 205 BT19 cases use +160/+320 effective Physical Attack in place
of +140/+280. With the same fixed Qi schedules, DPS increased by 0.458–0.833%.
Attack-based healing also changed in the 24 Deluge cases. Fixture selections
and fight durations stayed unchanged.

## Dust v5 (December 18, 2026)

Both [one-minute Dust presets](skill-data.md#cyclone-waltz-and-dummy-1-min)
use the 0.832 m Bubbles release movement and new fixed Qi schedules.
The regular preset is the default. Its second exhaustion covers the closing
Burn and Bury. The 100% PC route keeps Phantom Chime active until the
closing Waltz. The approved Fire / no-script fixtures all last 60 seconds.

| Preset  | Build             | BT18 previous |   BT18 v5 | BT19 previous |   BT19 v5 |
| ------- | ----------------- | ------------: | --------: | ------------: | --------: |
| Regular | Full Min          |     85,437.02 | 88,311.60 |     89,765.38 | 92,789.01 |
| Regular | Fully Relayed Max |     80,173.88 | 82,708.49 |     84,553.19 | 87,225.01 |
| Regular | Fully Relayed Min |     82,294.60 | 84,883.87 |     86,112.78 | 88,819.98 |
| 100% PC | Full Min          |     78,005.55 | 81,570.79 |     81,893.17 | 85,662.49 |
| 100% PC | Fully Relayed Max |     73,566.35 | 76,730.35 |     77,539.32 | 80,891.77 |
| 100% PC | Fully Relayed Min |     75,520.82 | 78,757.16 |     78,975.71 | 82,378.85 |

## Splendor Energy Surge correction (December 14, 2026)

The [40 ms preset](skill-data.md#bellstrike-splendor) uses priority 3 for
instant Vagrant Sword and priority 1 for ordinary charges. This admits
three direct Sword Q cancels and keeps two Deflects for Endurance.
Moving the fifth Sword Q ahead of the instant release at cast 25 restores
five Sword Qs in 84 waves. Shadow Step finishes at a simulated 59.900s.
These baselines assume it connects at 12 m. The 25 ms variant used the
same sequence and its four snapshots were retired.

| Build         |  BT | Previous DPS | Revised DPS |
| ------------- | --: | -----------: | ----------: |
| Full          |  18 |   100,473.82 |  102,842.96 |
| Full          |  19 |   105,849.96 |  108,345.89 |
| Fully Relayed |  18 |    97,215.85 |   99,508.63 |
| Fully Relayed |  19 |   102,538.92 |  104,958.78 |

## Splendor 84 waves at 40 and 25 ms (December 14, 2026)

The previous default allowed Vagrant Sword to cancel Daunting Strike at
its projectile request. The [revised presets](skill-data.md#bellstrike-splendor)
use Deflect at that point. Moving Sword Q ahead of the instant releases
preserves Mountain's Might refunds. The 40 ms route drops the fifth Sword Q
to keep all 84 waves inside 60 seconds. The 25 ms variant keeps it.
Each uses its own fixed BT19 Fully Relayed Qi schedule with Fire-Poison
and Voidrot Script.

| Build         |  BT | Previous DPS |  40 ms DPS |  25 ms DPS |
| ------------- | --: | -----------: | ---------: | ---------: |
| Full          |  18 |   102,332.97 | 100,473.82 | 101,169.95 |
| Full          |  19 |   107,806.17 | 105,849.96 | 106,584.45 |
| Fully Relayed |  18 |    99,015.01 |  97,215.85 |  97,890.27 |
| Fully Relayed |  19 |   104,435.79 | 102,538.92 | 103,252.77 |

## Umbra charged spacing (December 13, 2026)

The approved 40 ms [41 BB route](skill-data.md#umbra-sword-trial-dummy-presets)
uses two half-second retreats and full Specials to restore range for Sword
Charged. Dropping the second Flute and changing the attack sequence preserves
41 bursts while reducing Fire-only DPS by 2.61–2.89% across the eight BT18
and BT19 cases. BT19 Fully Relayed moves from 95,192.49 to 92,702.11 DPS.
The separate 20 ms route and its eight snapshots were retired. Dragon Head
is unchanged.

The independent BT19 Fully Relayed Fire-Poison and Voidrot calibration
exhausts Qi at 29.375216s. Three further thresholds are reached after
recovery. The fixed schedule reproduces all 5,657,305.60 damage.

## Umbra cooldowns and Qi recovery (December 13, 2026)

The 39 BB Dragon Head preset replaces both earlier DH routes at the default
40 ms. The 41 BB default uses Early Ghostly Step and cancels the second Sober
Sorrow after five hits. The 42 BB route at 20 ms takes six hits on that cast.
All three use the [fixed Qi calibration](skill-data.md#umbra-sword-trial-dummy-presets)
with the refill processed before simultaneous expiration damage. This prevents
Tidesurge from breaking an empty meter again when Exhausted ends.

The 24 retained cases cover four builds at BT18 and BT19. The eight cases for
the retired 25 ms route are removed. The guard uses Fire without a script.

| Preset                      | Previous BT19 Fully Relayed DPS | Updated DPS |
| --------------------------- | ------------------------------: | ----------: |
| 39 BB DH (previously 38 BB) |                       96,906.67 |   98,417.49 |
| 41 BB                       |                       95,188.84 |   95,192.49 |
| 42 BB, 20 ms                |                       96,220.20 |   96,931.99 |

## Bolt Double Flute (December 12, 2026)

The reviewed `bellstrikeBolt/bolt-dummy-1-min` update covers eight 60-second
fixtures. Five ordinary Blue VC recoveries end with Deflect. Moving Blue Special
ahead of Red Q after the third detonation leaves room for a Red VC finish.
Nine [fixed Qi events](skill-data.md#bolt-combat-implementation) reproduce the
BT19 Wraithstrike and Fire-Poison calibration. The guard uses Fire without a script.

| Build                  |        BT18 DPS |        BT19 DPS |
| ---------------------- | --------------: | --------------: |
| Full Hawkwing          | 93,385 → 93,823 | 97,868 → 98,328 |
| Full                   | 92,792 → 93,239 | 97,261 → 97,730 |
| Fully Relayed Hawkwing | 89,829 → 90,247 | 94,724 → 95,166 |
| Fully Relayed          | 89,235 → 89,661 | 94,122 → 94,574 |

## Deluge Echoes timing review (December 12, 2026)

Echoes now hits at 0.5963992753846155s and applies its buff at 0.600s.
Previously both occurred at 0.625s. The automatic Fan QQ cast follows the
same buff clock. These changes move damage and healing events within the
same 60-second rotations.

The approved refresh covers both builds at BT18 and BT19 for WTS and
WTS Team. WTS changes by less than 0.001 DPS and 0.012 HPS. WTS Team gains
38.79–43.35 DPS and loses 2.09–14.08 HPS. For example, Max Affinity BT18
moves from 47,794.91 to 47,835.96 DPS and 85,703.23 to 85,701.15 HPS on
WTS Team. Flamelash changes no preset results.

## Global action timing review (December 12, 2026)

The reviewed update covers 88 of 364 fixtures across seven rotations. All
durations remain unchanged. The [action timing changes](skill-data.md)
move hits and recovery gates. The priority changes affect early follow-up
eligibility. All bundled transitions remain eligible.

| Rotation                   | Cases |           DPS change |
| -------------------------- | ----: | -------------------: |
| Bolt Dummy 1 Min           |     8 | +0.7050% to +0.7137% |
| Deluge WTS                 |    12 | −0.0216% to +0.0294% |
| Deluge WTS Team            |    12 | −1.7119% to +0.0275% |
| Wings Dawnsun              |    10 | +0.0146% to +0.0170% |
| Wings Jadebreaker          |    10 | +0.0055% to +0.0063% |
| Strength Mhysa 5 Min       |    18 | −0.3070% to −0.0036% |
| Strength Mixed Dummy 1 Min |    18 | −1.0193% to −0.0050% |

Three faster Blue Tabs let Bolt's last Blue VC land twice. Earlier End of
Gale returns move both Wings breaks. The Bolt and Wings fixed Qi thresholds
follow their respective breaks. Echoes' 1.093s gate changes healing in eight
Deluge cases and reduces Qi Blade hits from 34 to 32 in WTS Team Fully
Relayed Min IB at BT19. In Strength Mixed Fully Relayed Min at BT18, fifteen
third-stage slams retain all 30 hits. Their total recovery increases by
0.1875s, pushing one Snowparting charged hit past 60 seconds.

## Umbra Sword Trial dummy presets (December 12, 2026)

The 24 reviewed cases cover four builds at BT18 and BT19. Each revised
rotation adds one Blood Burst in 60 seconds. All three fixtures include
Swallow’s Agility. The guard uses Fire and no script, while the fixed Qi
events were measured with Fire-Poison and Voidrot as described in
[the Umbra calibration](skill-data.md#umbra-sword-trial-dummy-presets).

| Rotation        | BT19 Fully Relayed previous DPS | Updated DPS |
| --------------- | ------------------------------: | ----------: |
| 38 BB DH, 40 ms |                       95,420.43 |   96,906.67 |
| 39 BB DH, 25 ms |                       94,899.53 |   96,938.36 |
| 41 BB, 40 ms    |                       94,172.31 |   95,188.84 |

The subsequent 25 ms revision moves Sober Sorrow before the first Sword
Special, reorders later Specials and recalibrates the fixed Qi events.
The eight approved cases gain 1.04–1.10% over the 39 BB DH result above.
BT19 Fully Relayed rises from 96,938.36 to 97,986.16 DPS in 60 seconds.

The additional 20 ms preset (`bellstrikeUmbra/dummy-1-min-42-bb-20ms`)
adds eight approved baselines. It uses Swallow’s Agility and lands 42
Blood Bursts without Dragon Head. Fully Relayed reaches 91,003.95 DPS at
BT18 and 96,221.73 at BT19 under the same Fire and no-script settings.

After applying the exported 12-second cooldowns, the 20 ms preset moves
the first Inner Track Slash earlier and updates the first 60% and second
40% Qi crossings. The automatic wait before the last Sober Sorrow is
about 8 ms. All eight revised cases were approved. Fully Relayed now
reaches 91,002.50 DPS at BT18 and 96,220.20 at BT19 with 42 bursts.

## Splendor fixed Qi thresholds (2026-12-12)

The 99.99% events let Jadeware respond to the first Qi loss of each bar.
On BT19 Fully Relayed, removing those events restored the previous DPS exactly.
The 29.99% events and regular Ghostly Step preserved that baseline. All four
runs still last 60 seconds.

| Build         | BT  | Previous DPS | Accepted DPS |
| ------------- | --- | -----------: | -----------: |
| Full          | 18  |   101,553.98 |   101,763.69 |
| Fully Relayed | 18  |    98,263.50 |    98,464.75 |
| Full          | 19  |   106,988.10 |   107,210.75 |
| Fully Relayed | 19  |   103,645.61 |   103,859.58 |

## Splendor 84 waves (2026-12-12)

The reviewed 40 ms Sword Trial dummy preset replaces the 15 ms 81-wave route
under its existing ID. The new 60-second fixtures use Swallow’s Agility,
Fire-Poison and Voidrot. Both Qi cycles use fixed times calibrated against the
BT19 Fully Relayed build as described in [skill data](skill-data.md#bellstrike-splendor).
The differences include setup and timing changes as well as the extra three waves.

| Build         | BT  | Previous DPS | Accepted DPS |
| ------------- | --- | -----------: | -----------: |
| Full          | 18  |    91,302.82 |   101,553.98 |
| Fully Relayed | 18  |    88,365.53 |    98,263.50 |
| Full          | 19  |    96,290.29 |   106,988.10 |
| Fully Relayed | 19  |    93,303.12 |   103,645.61 |

## December 11 Global Kite coefficient acceptance (2026-12-11)

The user approved 30 cases across the three 60-second Kite presets.
The level-100 Celestial Mandate coefficient and Physical flat terms increase,
with a smaller decrease in flat Bellstrike Attack. Falcon Pursuit's corrected
one-third hit ratio slightly reduces Snaring Lash Falcon damage. The combined
change increases total damage and DPS in every reviewed case.

| Preset     | Cases | BT19 Fully Relayed Min before | BT19 Fully Relayed Min accepted | DPS gain across cases |
| ---------- | ----: | ----------------------------: | ------------------------------: | --------------------: |
| Kite IV    |    10 |                     76,797.83 |                       76,798.09 |             0.23–0.27 |
| Kite BP    |    10 |                     80,362.32 |                       80,362.46 |             0.13–0.16 |
| Kite BP DH |    10 |                     78,877.13 |                       78,877.25 |             0.11–0.14 |

## Rotation combo and Quick Whaledraft acceptance (December 10, 2026)

The release refresh covers 30 build-and-level cases across three one-minute
presets. Draught BP restores Castlink before the first Quick Whaledraft of its
second drink cycle. Kite IV fits Celestial Mandate into Declared's readiness
window. Might breaks Qi on Stonebreaker Cleave's first contact, enabling the
Mountain Shaker follow-ups and applying Exhausted before the Quake.

| Preset     | Cases | Example BT19 build   | Previous DPS | Accepted DPS |
| ---------- | ----: | -------------------- | -----------: | -----------: |
| Draught BP |    16 | Fully Relayed Min BP |    97,881.98 |    98,171.20 |
| Kite IV    |    10 | Fully Relayed Min    |    76,765.53 |    76,797.83 |
| Might      |     4 | Fully Relayed Max    |    97,348.94 |    97,415.38 |

## Umbra 40 BB and 25 ms Dragon Head acceptance (December 9, 2026)

The user approved eight BT18 and BT19 cases for each preset. The standard
40 BB preset retains `dummy-1-min-38-bb` and uses full Sword QQQ before
Ghostly Step. The revised ending reaches 40 bursts at 40 ms without Endurance
food. The separate `dummy-1-min-38-bb-dh-25ms` preset equips Swallow’s Agility,
keeps both Flutes with Deflect, and casts Dragon Head in full during Exhausted.
Both rotations run for 60 seconds.

| BT19 Fully Relayed | Previous DPS | Accepted DPS | Accepted damage |
| ------------------ | -----------: | -----------: | --------------: |
| 40 BB              |    92,234.39 |    93,303.55 |    5,598,213.23 |
| 38 BB DH, 25 ms    |            — |    94,899.53 |    5,693,971.51 |

## Interrupt preset timing acceptance (December 6, 2026)

The user approved 64 build-and-level cases across eight presets. The
event-based interrupt rollout retimed those presets through explicit cancel
follow-ups, Defense holds, and revised Qi anchors. The rotation editor update
reproduced the preceding `main` commit (`16304125`) exactly across all 64 cases.
Only DPS and total damage changed in the approved cases.

| Path and preset              | Cases | Example BT18 build | Previous DPS | Accepted DPS |
| ---------------------------- | ----: | ------------------ | -----------: | -----------: |
| Kite Infinite Vitality       |    10 | Full Min BP        |    73,453.25 |    73,417.85 |
| Kite Infinite Vitality BP DH |     6 | Full Min BP        |    82,145.06 |    82,090.68 |
| Kite Infinite Vitality BP    |     6 | Full Min BP        |    82,857.29 |    82,802.91 |
| Splendor 81 Waves            |     4 | Full               |    91,243.85 |    91,302.82 |
| Umbra 37 BB DH               |     8 | Full Max Mystic    |    93,171.47 |    92,776.68 |
| Umbra 38 BB                  |     8 | Full Max Mystic    |    89,869.48 |    89,613.14 |
| Jade Three Rounds            |    18 | BP Max             |   110,936.41 |   110,934.98 |
| Might Dummy 1 Min            |     4 | Full Max           |    96,712.91 |    94,649.99 |

## Dust closing Burn and Bury acceptance (November 20, 2026)

The user accepted 30 ms ping and the closing 2.816-second Cyclone Waltz →
Deflect → Burn and Bury sequence. Both earlier Bubbles and the required
0.5-second movement remain. All fifteen converted Chime bonuses and all four
Burn and Bury hits land; the final Burn lands at 59.98463170163172 seconds.
The estimated Qi ramps follow the retimed break anchors. Duration stays at
60 seconds. Only the six regular Dust cases are refreshed; the 100% PC preset
and every other accepted case remain unchanged.

| Build                  | Solo Level |     Previous DPS |     Accepted DPS |
| ---------------------- | ---------: | ---------------: | ---------------: |
| dust-full-min          |         18 | 86614.8510146134 | 87242.5191134961 |
| dust-full-min          |         19 | 91009.7433896777 | 91671.8354507664 |
| dust-fully-relayed-max |         18 | 81222.1174044142 | 81778.4991671883 |
| dust-fully-relayed-max |         19 | 85662.4350825435 | 86250.7001196813 |
| dust-fully-relayed-min |         18 | 83363.8359202554 | 83933.5203060021 |
| dust-fully-relayed-min |         19 | 87235.2066943378 | 87832.8569133603 |

## Dust Cyclone rotation acceptance (November 17, 2026)

Only `bamboocutDust/dust-dummy-1-min` changes. The requested sequence retains
three fourteen-throw batches, replaces the fillers with Cyclone depletion and
two teleport returns, uses two Bubbles and Flute Cancel, and breaks Qi on the
second batch's first forward hit and on the last landed hit of the final Cyclone
at 59.8346317016317 seconds. Both Qi ramps are recalibrated to these anchors,
with ten seconds of Exhausted and four seconds of immunity before the second
ramp. The first Cyclone contributes eight ordinary
hits; the second holds for 3.11 seconds and also lands its terminal hit. Battle
End clips the final channel's terminal hit. Each spends five
separate Phantom Chime bonuses. All four Burn and Bury connections
land, and duration remains 60 seconds. Scarlet Spin now enforces its exported
20-second cooldown, keeping the third batch exactly 20 seconds after the second. Bonus damage uses the explicitly
documented CN fallback; see the Cyclone section in `skill-data.md`.

The user accepted the following results on 17 November 2026. Only the six
`bamboocutDust/dust-dummy-1-min` cases are refreshed. The 100% PC preset and
every other rotation retain their accepted values.

| Build                  | Solo Level |      Previous DPS |      Accepted DPS |    Previous damage |   Accepted damage |
| ---------------------- | ---------: | ----------------: | ----------------: | -----------------: | ----------------: |
| dust-full-min          |         18 | 78140.20981589983 |  86970.4431015344 |   4688412.58895399 | 5218226.586092064 |
| dust-full-min          |         19 | 82038.01465667303 | 91383.77734808942 |  4922280.879400382 | 5483026.640885365 |
| dust-fully-relayed-max |         18 | 73676.43364195916 | 81536.48199988695 |  4420586.018517549 | 4892188.919993217 |
| dust-fully-relayed-max |         19 | 77657.32295867709 | 85994.02082397901 | 4659439.3775206255 |  5159641.24943874 |
| dust-fully-relayed-min |         18 | 75630.18059195996 | 83685.26993989614 |  4537810.835517597 | 5021116.196393768 |
| dust-fully-relayed-min |         19 | 79092.05233583879 | 87571.44407882044 |  4745523.140150327 | 5254286.644729226 |

The user selected a 3.11-second second Cyclone hold on 17 November. It lands
the terminal hit while retaining the teleport recast and the third Scarlet
Spin's 42.29031585081585-second start. A full 3.95-second channel cannot retain
the return recast, whose source window closes at 3.3 seconds. The earlier filler
comparison preceded the updated Qi ramps; the accepted values above use the
current second Exhausted anchor.

## Splendor dummy Peerless correction (November 14, 2026)

The user requested fixing Peerless eligibility after reviewing its roughly
1.22% DPS effect. All supported practice targets are boss-classified, so
Daunting Strike and both Qiankun's Lock variants no longer grant this non-boss
buff. The original 81-wave rotation is unchanged and still lands every wave;
its final hit moves from 57.472s to 58.272s at 15 ms ping. Its four snapshots
are corrected; other paths' accepted baselines remain unchanged.

| Build         | Solo Level | Previous DPS      | Corrected DPS     |
| ------------- | ---------- | ----------------- | ----------------- |
| Full          | 18         | 91013.41147213621 | 89895.42409305154 |
| Full          | 19         | 95378.39312587763 | 94212.70078797726 |
| Fully Relayed | 18         | 87923.96461133318 | 86844.81417088356 |
| Fully Relayed | 19         | 92256.60382730719 | 91129.94950270587 |

## Splendor original-rotation fallback (November 14, 2026)

The user requested reverting the 84-wave rotation after identifying that the
practice dummy has boss classification and should not grant Peerless Stance.
Restore the original `Dummy 1 Min 81 Waves` sequence, translated display names,
and its four previously accepted build/level snapshots. The 84-wave candidate
and its timing-dependent regression test are withdrawn. This is a preset
rollback; the simulator's existing target-classification behavior is unchanged
and still requires a separate correction and DPS review. Other paths retain
their current accepted rotations and snapshots.

## Dust Global 2.4 filler acceptance (November 14, 2026)

The user approved one additional Bubbles before full Flute in the 100% Phantom
Chime preset. Its six build/level cases gain 0.29–0.31% DPS while retaining
60-second duration, 84 Scarlet Spin hits, Phantom Chime coverage after the
opening ramp, and all four Burn and Bury connections. Fully Relayed Min at
level 19 changes from 79446.53793446165 to 79678.73961182867 DPS, or
4766792.276067699 to 4780724.37670972 total damage. The extra Bubbles and its
Resonance replace the closing Soaring Spin's single landed hit. The regular
Dust preset and other paths' accepted snapshots remain unchanged.

## Serene Breeze timing acceptance (November 13, 2026)

The user approved the weapon-specific Serene Breeze hit markers and MOVEPOST
interrupt durations, the retimed Grounded Dummy 30 Sec IV sequence, and release.
The reviewed snapshot update covers the four Deluge one-minute rotations,
Jade Flying, and Jade Three Rounds across their builds at breakthroughs 18/19.
Other snapshots retain their accepted values.

Grounded removes Serene and uses full Forsaken Fame recovery before Soaring
Spin. All 18 build/level cases retain perfect dodges at 5.5, 11.5, 17.5 and
23.5 seconds. Fully Relayed Max BP at level 19 changes from
121328.09076923382 to 120843.5593414214 DPS, or 3639842.7230770146 to
3625306.780242642 total damage over the same 30 seconds. Across Grounded
builds the decrease is 0.321–0.403%, replacing the rejected delayed-dodge sequence.

Deluge's reviewed changes range from -0.0691% to +0.0029%, and Flying loses
0.0129–0.0155%, through shifted hit and follow-up timings. Flying's fixed
Qi thresholds are realigned with the new break time; this preserves exactly
the reviewed DPS and total damage across all 18 cases. All durations remain
60 seconds. Switched action times resolve at cast/component start, and legacy
event migration uses the switch fallback when weapon context is unavailable.

## Bolt Hawkwing presets (November 9, 2026)

The user requested release of the Hawkwing variants and selected Fully Relayed Max Build Hawkwing as the default. Each variant uses four-piece Hawkwing and replaces only the right weapon additional Affinity with Max Void Attack. All existing snapshots remain unchanged. The four new 60-second baselines are:

| Build                            |       Solo 18 DPS |       Solo 19 DPS |
| -------------------------------- | ----------------: | ----------------: |
| Full Max Build Hawkwing          | 90020.32271020804 |   94366.836061932 |
| Fully Relayed Max Build Hawkwing | 86611.19095330361 | 91331.16241962161 |

## Bolt public Preview acceptance (November 9, 2026)

The user accepted Bolt's completed Dummy 1 Min calculation and requested
release with the Preview badge retained and no Dev-mode requirement.
The default preset and its public non-relayed graduate counterpart are accepted:

| Build             | Solo Level | DPS               | Total damage       | Duration |
| ----------------- | ---------- | ----------------- | ------------------ | -------- |
| Full Max          | 18         | 89552.46117118334 | 5373147.670271001  | 60s      |
| Full Max          | 19         | 93852.33120780764 | 5631139.8724684585 | 60s      |
| Fully Relayed Max | 18         | 86112.86359537291 | 5166771.815722374  | 60s      |
| Fully Relayed Max | 19         | 90795.0264579321  | 5447701.587475926  | 60s      |

All 326 previously accepted fixtures remain bit-identical. Only Bolt's
records were added. The user's subsequent Affinity-to-Momentum request
replaces the greaves' additional Affinity roll in both layouts. At Solo 19,
Fully Relayed changes from 90,478.44162539956 to 90,795.0264579321 DPS and
39.390607567567564% effective Affinity; Full Max remains capped at 40%.
The highest-only Art rule does not change these presets' baseline damage,
because neither has duplicate Arts of the same family.
The release guard retains its existing baseline
levels 18/19; progression and preset tests cover the added levels through 25. The fully progressed Solo-25 result and per-skill breakdown are retained
in [the Level 25 report](reports/bolt-solo-25-2026-11-09.md).

## Draught Max Mistwing acceptance (November 8, 2026)

The user approved replacing T6 Envigorated Warrior with T6 Mistwing in the
ordinary Full Max and Fully Relayed Max builds. Min builds retain Envigorated
Warrior, and BP builds retain Breaking Point. Across both one-minute rotations
and breakthroughs 18/19, the eight affected Max cases lose 0.634–0.915% DPS.
Durations remain 60 seconds; all other snapshots are unchanged.

| Build / rotation            |   BT18 DPS before | BT18 DPS accepted |   BT19 DPS before | BT19 DPS accepted |
| --------------------------- | ----------------: | ----------------: | ----------------: | ----------------: |
| Full Max / regular          | 87407.01121148147 |  86651.9669841891 |  92197.3689254502 | 91400.72626228178 |
| Fully Relayed Max / regular | 84873.49795000324 | 84097.25312916964 | 89968.16207997708 | 89144.69541584094 |
| Full Max / BP               | 89337.11799987682 |  88770.5361606794 | 94225.54903068783 | 93627.77043914614 |
| Fully Relayed Max / BP      | 86782.60940614161 | 86192.15091273491 | 91982.92475952947 | 91356.48075041253 |

## Pre-battle hit correction acceptance (November 5, 2026)

The user approved the lower damage results caused by excluding pre-battle hits
from on-hit processing, including weapon-set buffs and Morale Chant stacks.
Direct skill buffs remain available before battle. The accepted changes cover
192 cases across Wind, Jade, Wings, Might, and Strength, with unchanged durations.
DPS decreases range from 0.054–0.121% for Wind, 0.027–0.254% for Jade,
0.036–0.262% for Wings, 0.378–0.380% for Might, and 0.152–0.992% for Strength.
These snapshots use the committed presets; subsequent uncommitted Jade edits
are excluded from this acceptance.

## Jade acceptance (November 3, 2026)

The user approved the current Jade snapshots for commit and release. The accepted
catalog covers all four rotations, nine builds, and breakthroughs 18/19 (72 cases).
It includes the Thunderous, BP, and BP Mystic families, legal FF/UF cancel chains,
the 35-Blossom Phoenix refill, and the consolidated Vernal frequent-projectile
attunement. Grounded retains 146 UF projectile hits with its final UF at
51.686921s and the Toad / Fan Q cancel / extra FF refresh sequence. The 30-second
IV rotation uses Serene Breeze between FF cancel and Soaring to preserve dodges.
The reviewed combat corrections and existing Flying/Hybrid presets are included;
further Flying/Hybrid optimization requires a new snapshot review. Other paths'
accepted values are not refreshed by this approval.

`npm run test:dps` compares every non-empty preset rotation, including WIP paths
against `tests/snapshots/rotation-dps.json`. It checks each resolved rotation
for missing combo prerequisites, invalid interrupts, and skipped casts.
The release deployment workflow runs this guard before publishing, including
manual deployments. Ordinary build, tests, watch mode, and PR/main CI exclude
the accepted-DPS comparison while retaining its coverage, selector, and
comparison-algorithm tests.

## Fixture selection

`tests/helpers/dps-snapshot-fixtures.ts` discovers rotation JSON files from each
path's existing rotation directory and every build JSON in the same build group.
Every non-empty rotation is paired with every build in that group, at breakthrough
19, including builds with different weapon configurations. The production
bundle uses the build's configured weapons and the rotation's recorded actions.
Might uses `dummy-1-min` for finite Vitality and `dummy-1-min-iv` for infinite Vitality. The v1 storage format retains the former finite ID to distinguish it from older IV selections.
Cases use stable `<pathId>/<rotationId>/<buildId>/<breakthrough>` keys, so changing
a path's default build does not change the snapshot catalog or calculation inputs.
Empty planner rotations are excluded. The coverage test independently enumerates
the build/rotation cross product. The release guard detects missing and obsolete
baseline keys. Rotation and path update selectors include every matching build;
including a build ID selects only that build's cases.

On October 21, 2026, the user approved expanding coverage to every build/rotation
pair and accepting their current calculated values. This replaces the previous
default-build cases and Deluge-only additional build cases. The shared behavioral
fixture loader still selects defaults and explicit rotation overrides; only the
release case loader expands to all builds.

Current snapshot calculations use breakthrough 19, each rotation's saved ping (40 ms
by default), Simmering Fish Slices,
Fire Divinecraft, no Script, and no global or skill overrides. The rotation
supplies its actions and encounter flags; the build supplies its weapons, gear,
Inner Ways, and sets. Fixtures are passed to `src/application/graduation.ts`'s
`buildPresetRotationBundle` and `calculateRotationBaseline`, the production
calculation pipeline. No browser preferences or duplicate damage formulas enter
the check.

The shared rotation-fixture loader retains its breakthrough-17 default for
existing behavioral tests. `loadDpsSnapshotCases` explicitly selects 19
for the release guard and its coverage checks; that default cannot select the
snapshot environment.

## Accepted values and review gate

On October 26, 2026, the user accepted the defense correction from 446 to 500
for breakthroughs 18 and 19 and approved refreshing all 222 preset baselines.
The higher enemy defense lowers DPS and total damage by 0.95–1.50%, with no
duration changes. For example, `bamboocutDust/dust-dummy-1-min-100pc/dust-full-min/18`
changes from 78,106.31550827304 to 77,037.10483776833 DPS. Enemy level,
Judgement Resistance, and HP are unchanged by this correction.

The current baseline set replaces the twenty breakthrough-17 cases with forty
cases at breakthroughs 18 and 19, as requested. These use the corrected flat
breakthrough rewards as well as each level's gear, Enhancement, Arsenal, sets,
Inner Ways, and martial-art talents. Earlier numerical acceptance notes in this
document describe historical breakthrough-17 baselines unless stated otherwise;
the snapshot JSON contains the current exact values.

The October 2026 Umbra release uses the user-approved current damage for all
presets. This includes the new WIP Umbra rotation, weapon-specific Deflect timing,
Endurance recovery before combat, and the approved Splendor Qi and Might Defense
alignment repairs. The snapshot JSON records the exact accepted values.

Schema version 2 replaces the old one-case-per-path file. Each case records its
fixture, DPS, total damage, HPS, total healing, and duration. HPS and total
healing come directly from the production calculation metrics. Cases without
healing record zero for both fields. The gate fails on:

- Any change beyond 4 units in the last place in DPS, total damage, HPS, total healing, or duration,
  independently for each rotation and in either direction.
- Missing or removed rotation coverage.
- A changed build, rotation, martial-art pair, or fixed environment.
- Non-finite, zero, or negative DPS, damage, or duration.
- Missing, non-finite, or negative HPS or total healing.

The budget is counted in ULPs rather than a percentage because the damage
pipeline is bit-deterministic: it uses only exactly specified IEEE-754
operations, accumulates in a fixed single-threaded order, and takes no
locale-, time-, or random-dependent input. The same inputs must therefore
reproduce the same bits. Four ULPs absorbs a single-representation shift from a
summation reassociation or an engine change and rejects every real change; a 1%
band was roughly 8x10^11 ULPs wide and silently accepted unreviewed edits. All
five stored numbers are compared, and changes accumulate against the last
accepted value, not the previous test run.

At the user's request, expanded non-Deluge baselines preserve the values from
before this session's ping, timing, and preset changes. They were reconstructed
using rotation and skill data from revision
`f13eee3e2c6bc5b1a547a54bff7679110418fdf9` with zero ping. The production
calculator reproduced the existing Kite, Might, and Strength accepted baselines
exactly before seeding their additional rotations. Their fixture ping is
explicitly 0; comparison with the current 40 ms environment intentionally flags
an environment change until each new result is reviewed.

All four Deluge rotations instead use the user-approved current data and 40 ms
ping. WTS Team's prior accepted value was reproduced exactly. These values cover
the Poet timing changes, aligned Deflects, revised Mystic timing, and opening WTS
delays where present. The existing Deluge acceptance is preserved.

Both Kite presets now use the user-approved current data and 40 ms ping:
regular Kite is 54,487.60 DPS and Kite BP is 60,168.91 DPS. These supersede
their pre-ping baselines and include the revised skill timings and damage,
VC readiness, defensive attack alignment, BP Qi-break anchor, and the updated
Light Attack Falcon coefficients.

Strength's Mixed Dummy 1 Min now uses its user-approved current result at 40 ms
ping: 65,625.29 DPS, replacing the previous 65,165.49 DPS snapshot (+0.71%).
Removing ping from Burning Heart's second and third charge stages accounts for
442.42 DPS of the increase; shortening Grave Frost's cast from 1.832 to 1.605
seconds accounts for the remaining 17.38 DPS. The General's Bane opener and
0.33-second delay before the later Legion Summon remain included.

Strength's Mixed Dummy Infinite Vitality 1 Min now uses its user-approved result
at 40 ms ping: 66,557.16 DPS, replacing 66,827.33 DPS at zero ping (-0.40%).
This includes the Burning Heart ping exemptions, paired dummy attacks, and the
combat-start anchor on the final hit of the first Fleeting Trace. Its dodge
activates Mystery DMG Boost on the 11.5-second dummy attack. The accepted value
was later raised to 66,557.16 DPS when the Heng Blade Varied Combo base damage
bonus was modelled explicitly instead of folded into its coefficient.

Strength's Mixed Dummy Smolder Poet 1 Min now uses its user-approved result at
40 ms ping with Infinite Vitality enabled: 66,371.50 DPS, replacing 63,485.87 DPS
at zero ping with finite Vitality (+4.55%). Infinite Vitality removes the previous
Mystic damage scaling from available Vitality. The current skill timings and
60-second cutoff remain, including the final Flute tick falling outside combat.

Strength's Pure Dummy 1 Min now uses its user-approved result at 40 ms ping:
63,888.11 DPS, replacing 64,359.42 DPS at zero ping (-0.73%). This includes
the 1.605-second base Heng LC cast (0.955 seconds with Forgetfulness),
the revised fillers that avoid immediate VC-to-Tab transitions, and the
additional LC/VC pair. All 13 LC casts are fast and land all four hits.
Might's Dummy 1 Min now uses its user-approved result at 30 ms ping:
77,276.26 DPS, replacing 76,333.79 DPS at zero ping (+1.23%). It includes the
current Avalanche timing and damage, first-hit battle-start anchor, revised
Cleave sequence, and attack-driven Defense holds. The added final Cleave lands
its first hit at 59.734 seconds for 68,063.54 damage; its Quake at 60.022 seconds
falls outside the 60-second combat window. This adds 1,134.39 DPS compared with
the preceding 76,141.87 DPS rotation.

Strength's Mixed Double Stab now uses its user-approved result at 40 ms ping:
65,564.25 DPS, replacing 65,244.22 DPS at zero ping (+0.51%). This includes
the revised opener and skill sequence, Burning Heart charge/slam ping exemptions,
and the later Heng LC timing update. Its accepted value was likewise raised from
65,563.95 DPS by the same Heng Blade Varied Combo rescaling. All current preset
snapshots have now completed the ping-transition review.

Wind's Dummy 1 Min Infinite Vitality uses the user-approved current rotation and
`wind-fully-relayed-min` build at 40 ms ping: 67,931.14 DPS over 60 seconds,
with 4,075,868.36 total damage. This user-approved refresh replaces the initial
67,575.85 DPS baseline after correcting Flamelash's judgment-bypassing critical
bonus and updating Wind's weapon affixes. It includes the current Hellfire,
Enhanced Rodent Rampage, delayed Rodent hits, and authored rotation adjustments.

Might's latest approved refresh is 78,121.61 DPS, replacing 77,276.26 DPS
(+1.09%). It includes Thundercry's restored Physical Attack Up talent and all
four added HP/defense enhancement entries in system progression. The added HP
also feeds Thundercry's charged/varied-combo talent scaling; the preset remains
at 30 ms ping with the same combat duration.

Dust's Dummy 1 Min keeps the 58,334.43 DPS baseline accepted with its
implementation, at the rotation's own 20 ms ping, with 3,500,065.96 total damage.
It is the path's only preset rotation, so promoting Dust from WIP to available
changed no snapshot.

Dust's Dummy 1 Min now uses its user-approved result at the rotation's own 35 ms
ping: 57,947.14 DPS, replacing 58,402.80 DPS (-0.78%), with 3,476,828.22 total
damage. Piercing Dart's seven sweep coefficients were corrected against the
`20702104` `timings.hitCoefficients` curves at level 100, which lowers the
seven-hit coefficient total from 9.5782 to 3.62181; the old values repeated one
coefficient across hits 4-7. The measured seven-hit marker series and the
four-hit release's cast time were also corrected, and the rotation's Qi steps
re-anchored so the exhaust stays on the second Scarlet Spin's sixth forward hit.
Timing and coefficients account for +0.085% and -0.843% respectively. Because
Piercing Dart is a small share of this rotation's damage, a 62% coefficient
correction moves total DPS by under 1%.

Dust's second rotation, `dust-dummy-1-min-100pc`, uses its
user-approved result at its own 40 ms ping: 58,915.82 DPS with 3,534,949.26 total
damage over 60 seconds. It anchors battle start on the four-hit release's first
hit, which depends on the anchored action's own resolved time rather than its
position in the action array, so the release's own Soul Loss applications land in
combat and the opener breaks Soul Loss. Its whole sequence fits the window, so
unlike the first rotation it has no unreachable trailing step. Its exhaust sits on
the fifth forward hit of the second Scarlet Spin, which covers that spin's denser
middle instead of its tail and replaced 58,899.96 DPS (+0.027%) with the approved
value above.

Both Dust rotations then moved together when a Scarlet Spin throw was made to crit
the Resonances it summons, taking Dummy 1 Min to 59,450.02 DPS (3,567,001.03 total
damage) and the 100% Phantom Chime rotation to 59,121.24 DPS (3,547,274.56), each
+0.35% with an unchanged 60-second duration. Every 3rd catch grants Fragrant Song
and the throw that spends it summons two Resonances, so 12 throws per rotation
own 24 sites and 21 of them resolve before the fight ends. See
[skill-data.md](skill-data.md) for why the bonus needs a per-throw marker.

## Updating reviewed rotations

Run `npm run test:dps`, explain each affected rotation's old/new result and cause,
and obtain acceptance before updating it. `DPS_UPDATE_IDS` accepts an exact case
ID, a `<pathId>/<rotationId>` prefix to select both breakthroughs, a path ID to
select all its rotations and breakthroughs, or `all`. Unselected baselines remain
unchanged; unknown or overlapping selectors fail.

In PowerShell:

```powershell
$env:DPS_UPDATE_IDS = "bamboocutKite/dummy-1-min-iv-bp"
try {
  npm run snapshots:dps:update
} finally {
  Remove-Item Env:DPS_UPDATE_IDS
}
```

In a POSIX shell:

```sh
DPS_UPDATE_IDS="silkbindDeluge" npm run snapshots:dps:update
DPS_UPDATE_IDS="stonesplitStrength/pure-dummy-1-min stonesplitMight/dummy-1-min" npm run snapshots:dps:update
```

Use `all` only after every current rotation has been accepted; it also removes
obsolete baseline keys. Leave the variable unset during release checks. Inspect
the resulting diff and run formatting, build, and release snapshot checks before
publishing. Focused mechanic tests remain necessary when timing or buff changes
can offset each other in total DPS.

## Accepted: 33 ms DOT timer wheel

The timer-wheel data change adopts 528 ms burn intervals, 1,023 ms other DOT
intervals and adjusted positive initial delays, plus 132 ms Hellfire drains.
Smolder and Combustion now tick immediately; their initial lifetimes and
extensions preserve single-cast tick totals. Slower DOT cadence changes tick
counts and downstream trigger/resource feedback. Longer Hellfire retention
increases Wind damage. Umbra also uses the canceled Stage 1 Slash preset
and recalibrated Qi milestones. These results include the current working-tree changes.

The user accepted all 17 preset changes on 2026-10-11, and their snapshots
were refreshed after review. Every affected duration remains 60 seconds;
total damage is DPS multiplied by 60. Exact DPS values follow.

| Rotation path                                            |       Previous DPS |       Accepted DPS |
| -------------------------------------------------------- | -----------------: | -----------------: |
| `bamboocutDust/dust-dummy-1-min-100pc`                   |  59162.81970722088 | 63125.513140949406 | 3549769.1824332527 | 3787530.7884569643 |
| `bamboocutDust/dust-dummy-1-min`                         |  59428.59338014854 |  63328.31151211581 | 3565715.6028089123 | 3799698.690726949  |
| `bamboocutKite/dummy-1-min-infinite-vitality`            |    55737.139443286 |  57451.30293458791 | 3344228.36659716   | 3447078.1760752746 |
| `bamboocutKite/dummy-1-min-iv-bp`                        |  61467.81864820691 | 62596.641810462184 | 3688069.1188924145 | 3755798.508627731  |
| `bamboocutWind/wind-dummy-1-min-infinite-vitality`       |  69171.64928913544 |  69226.94478501238 | 4150298.9573481265 | 4153616.687100744  |
| `bellstrikeSplendor/dummy-1-min-81-waves`                |  65349.68233467729 |  65623.09394740312 | 3920980.940080637  | 3937385.636844187  |
| `bellstrikeUmbra/dummy-1-min-38-bb`                      |  79816.92602300833 |  79820.02675353442 | 4789015.5613805    | 4789201.605212065  |
| `silkbindDeluge/dummy-1-min-regular-fire`                | 29795.703973489002 |  29793.61498851086 | 1787742.2384093401 | 1787616.8993106517 |
| `silkbindDeluge/dummy-1-min-smolder`                     | 36504.170596575765 |  36654.94652217669 | 2190250.235794546  | 2199296.791330601  |
| `silkbindDeluge/dummy-1-min-wts-team`                    |   38839.4023092996 |  38486.36615934393 | 2330364.138557976  | 2309181.9695606357 |
| `silkbindDeluge/dummy-1-min-wts`                         | 35571.006125529166 | 35965.542258448586 | 2134260.36753175   | 2157932.5355069153 |
| `stonesplitMight/dummy-1-min`                            |  79503.85066834385 |  79486.75718449506 |
| `stonesplitStrength/mixed-dummy-1-min-double-stab`       |  66771.02076597798 |  66752.02424355024 |
| `stonesplitStrength/mixed-dummy-1-min`                   |  67395.84544895132 |  67395.58756016383 | 4043750.72693708   | 4043735.2536098287 |
| `stonesplitStrength/mixed-dummy-infinite-vitality-1-min` |  67757.04178633557 |   67759.9259617702 | 4065422.5071801343 | 4065595.5577062126 |
| `stonesplitStrength/mixed-dummy-smolder-poet-1-min`      |  67656.17965543146 |  67943.77984410097 | 4059370.779325888  | 4076626.7906460576 |
| `stonesplitStrength/pure-dummy-1-min`                    |  62302.13462491019 |  62120.66959661327 | 3738128.0774946115 | 3727240.175796796  |

## Wings Preview and Morale Chant healing review (2026-10-12)

The user confirmed that Morale Chant's T6 healing proc puts its damage proc on
the same 10-second cooldown, and accepted these four Deluge changes. Healing
also builds Yi River stacks. In WTS Team, healing takes the shared cooldown
before all five former damage procs; the lost 41,625 damage is partly offset by
earlier stack bonuses, producing a net loss of 38,012 damage over 60 seconds.

| Deluge rotation |      Previous DPS |       Accepted DPS |
| --------------- | ----------------: | -----------------: |
| Regular Fire    | 29803.73756241419 | 29795.703973489002 |
| Smolder         | 36628.55379060283 | 36504.170596575765 |
| WTS             | 35847.48213895326 | 35571.006125529166 |
| WTS Team        | 39472.94285759795 |   38839.4023092996 |

The user also accepted the initial Wings Preview snapshots: Jadebreaker at
50343.070273433346 DPS and Dawnsun at 35943.38925113531 DPS. Both use the
Fully Relayed Min Build and a 60-second encounter. Remaining Wings limitations
are tracked in `wings-implementation-audit.md`. All other accepted snapshots
remain unchanged.

## Wings attribute multiplier correction review (2026-10-12)

The user accepted the corrected Wings snapshots after reviewing the duplicated
primary-attribute multiplier. Both Wings skill files now retain equal Physical
and attribute coefficients; the shared damage calculator applies the 1.5 primary
Silkbind multiplier once. Flat damage, timing, and rotation sequences are unchanged.

At breakthrough 17 on Fully Relayed Min, Dawnsun changes from
35,943.38925113531 to 32,612.608937578592 DPS and from 2,156,603.355068119
to 1,956,756.5362547156 total damage. Jadebreaker changes from
50,343.070273433346 to 45,143.906152993135 DPS and from 3,020,584.216406001
to 2,708,634.3691795883 total damage. Both durations remain 60 seconds.
Only these two reviewed snapshots were refreshed.

The corrected comparisons retain Min as the best of the four Wings layouts at
both gear tiers. Double Min returns to Physical penetration, and Graduate uses
the winning non-relayed Min layout at both tiers. These preset changes do not
change the snapshot fixture, which continues to use Fully Relayed Min.

## Wings rotation and translation review (2026-10-13)

The user accepted the revised Wings presets after reviewing the opener, first-round
ordering, Qi break on the second Ripple's final hit, Smolder 2-hit cancel at skill
25, and infinite Vitality. Qi restores after ten seconds of Exhausted; the next
59.99% and 39.99% markers repeat the original depletion rate from that recovery.
The current first-round order retains the documented brief Cloudshear gap;
Smolder at skill 25 adds roughly 0.56 seconds without Cloudshear before the final Ripple.
End of Gale reapplies Driftbreeze. Skill translations and the EndOfGale and
RhythmOfAccord ID migrations preserve saved rotations and overrides.

| Preset      |       Previous DPS |      Accepted DPS | Previous total damage | Accepted total damage |
| ----------- | -----------------: | ----------------: | --------------------: | --------------------: |
| Jadebreaker | 46137.050187336594 | 49308.01325488668 |    2768223.0112401955 |    2958480.7952932008 |
| Dawnsun     |  33754.85510594089 | 36207.09043887357 |    2025291.3063564536 |     2172425.426332414 |

Both encounters remain 60 seconds and use the existing Fully Relayed Min fixture.
Only the two reviewed Wings snapshots were refreshed.

## Accepted: numerical balance patch and ping-independent skills (2026-10-15)

Scarlet Spin's parent ignores ping and its queued stages no longer request
trigger ping. All Mystic records, including composite components and cancel
variants, ignore ping. Both castable Deflect variants already ignored ping.
Dragonquench - Inebriate is deferred until its skill record exists.

The user approved these results for release on 2026-10-15 after reviewing the
numerical changes, Dust rotation repair, Deluge Intoxicated timing, and Pure
Strength Morale Chant cooldown effect. The affected snapshots are refreshed;
every encounter remains 60 seconds.

Every affected rotation retains its 60-second combat duration. Mystic latency changes affect event timing, buff coverage, periodic damage,
cooldown availability, and which attacks fit before Battle End. Dust additionally
starts 14 rather than 13 throws per full Scarlet Spin cast. Its 100% Phantom Chime
preset gains three Stage 2 throws and six Resonance rows. The regular Dust preset replaces the middle Soaring Spin with Dreamwrought Bubbles to preserve all 14 throws and all four Burn and Bury hits within Battle End. Soulbreak T6 settlement increases from 10% to 12% in both Dust presets. Kite additionally gains 12% Falcon base damage and the Bursting Nine decay floor increases from 10% to 20%; the latter also affects Pure Strength with infinite Vitality. Splendor gains the two Exhausted Qi Imbalance bonuses increasing from 8% to 10%. The BP CD marker has no damage effects.

The authored Qi ramps for Dust, Splendor, Umbra, and Wings have been recalibrated
to retain their documented hit anchors and depletion proportions. Might's first
three Defense durations gain 0.06, 0.03, and 0.03 seconds to retain the intended
dummy attack pairs; its accepted DPS remains unchanged. Deluge WTS's earlier
Mystic inputs can now reach the second manual Umbrella Special before its own
cooldown is ready; ordinary cooldown waiting keeps that cast valid.

| Rotation                                                 |       Previous DPS |       Accepted DPS | Previous total damage | Accepted total damage |
| -------------------------------------------------------- | -----------------: | -----------------: | --------------------: | --------------------: |
| `bamboocutDust/dust-dummy-1-min`                         |  59428.59338014854 |  63328.31151211581 |    3565715.6028089123 |     3799698.690726949 |
| `bamboocutDust/dust-dummy-1-min-100pc`                   |  59162.81970722088 | 63125.513140949406 |    3549769.1824332527 |    3787530.7884569643 |
| `bamboocutKite/dummy-1-min-infinite-vitality`            |    55737.139443286 |  57451.30293458791 |      3344228.36659716 |    3447078.1760752746 |
| `bamboocutKite/dummy-1-min-iv-bp`                        |  61467.81864820691 | 62596.641810462184 |    3688069.1188924145 |     3755798.508627731 |
| `bamboocutWind/wind-dummy-1-min-infinite-vitality`       |  69171.64928913544 |  69226.94478501238 |    4150298.9573481265 |     4153616.687100744 |
| `bellstrikeSplendor/dummy-1-min-81-waves`                |  65349.68233467729 |  65623.09394740312 |     3920980.940080637 |     3937385.636844187 |
| `bellstrikeUmbra/dummy-1-min-38-bb`                      |  79816.92602300833 |  79820.02675353442 |       4789015.5613805 |     4789201.605212065 |
| `silkbindDeluge/dummy-1-min-regular-fire`                | 29795.703973489002 |  29793.61498851086 |    1787742.2384093401 |    1787616.8993106517 |
| `silkbindDeluge/dummy-1-min-smolder`                     | 36504.170596575765 |  36654.94652217669 |     2190250.235794546 |     2199296.791330601 |
| `silkbindDeluge/dummy-1-min-wts`                         | 35571.006125529166 | 35965.542258448586 |      2134260.36753175 |    2157932.5355069153 |
| `silkbindDeluge/dummy-1-min-wts-team`                    |   38839.4023092996 |  38486.36615934393 |     2330364.138557976 |    2309181.9695606357 |
| `silkbindWings/wings-dummy-1-min-dawnsun`                |  36207.09043887357 | 36219.849963928216 |     2172425.426332414 |     2173190.997835693 |
| `silkbindWings/wings-dummy-1-min-jadebreaker`            |  49308.01325488668 |  49326.60872559312 |    2958480.7952932008 |    2959596.5235355874 |
| `stonesplitStrength/mixed-dummy-1-min`                   |  67395.84544895132 |  67395.58756016383 |      4043750.72693708 |    4043735.2536098287 |
| `stonesplitStrength/mixed-dummy-infinite-vitality-1-min` |  67757.04178633557 |   67759.9259617702 |    4065422.5071801343 |    4065595.5577062126 |
| `stonesplitStrength/mixed-dummy-smolder-poet-1-min`      |  67656.17965543146 |  67943.77984410097 |     4059370.779325888 |    4076626.7906460576 |
| `stonesplitStrength/pure-dummy-1-min`                    |  62302.13462491019 |  62120.66959661327 |    3738128.0774946115 |     3727240.175796796 |
| `stonesplitStrength/pure-dummy-1-min-infinite-vitality`  | 64326.782954570765 | 64908.049594465505 |    3859606.9772742465 |      3894482.97566793 |

Deluge Smolder waits 0.35s before its third Dragon’s Breath so Intoxicated expires before the cast. This avoids the subsequent Poet drink, restoring total Vitality consumption from 390 to 380 and raising DPS from 36123.50704105259 to 36654.94652217669. This corrected result is accepted for release.

## Reviewed intermediate results: Hawkwing and follow-up numerical corrections (2026-10-15)

Hawkwing changes from 2% Physical Attack to 1.8% Physical and Bellstrike Attack per stack. Bursting Nine’s second volley now uses the intended 20% decay floor at half strength. The rank-14 Phalanxbane/Mortal no-flat-attack compensation is 0.725%; Adaptive Steel’s stat bonus moves to T5; Seasonal Edge T0 lasts ten seconds. The latter changes do not alter the existing breakthrough-17/T6 preset fixtures.

| Rotation                                                |       Accepted DPS |        Current DPS |    Accepted damage |    Current damage | Duration |
| ------------------------------------------------------- | -----------------: | -----------------: | -----------------: | ----------------: | -------: |
| `bamboocutKite/dummy-1-min-infinite-vitality`           |  57451.30293458791 | 57742.087938329154 | 3447078.1760752746 | 3464525.276299749 |      60s |
| `bellstrikeUmbra/dummy-1-min-38-bb`                     |  79820.02675353442 |  80563.87172526262 |  4789201.605212065 | 4833832.303515757 |      60s |
| `stonesplitStrength/pure-dummy-1-min-infinite-vitality` | 64908.049594465505 |  65079.61639668009 |   3894482.97566793 | 3904776.983800805 |      60s |

All combat durations remain sixty seconds. Umbra changes through Hawkwing; Kite and Pure Strength infinite Vitality change through Bursting Nine. The other seventeen preset results remain bit-identical. These intermediate results isolate the combat corrections before the food replacement below.

## Accepted: Clay Oven Flatbread and numerical corrections (2026-10-15)

Clay Oven Flatbread replaces the previous attack food, increasing effective Physical Attack from 120–240 to 140–280. All presets use this selection. The following comparison includes the reviewed Hawkwing and Bursting Nine corrections above; Wings display translation changes do not alter combat. Every duration remains 60 seconds, so total damage changes by sixty times the DPS difference. The user approved all twenty results for release on October 15, 2026; the accepted snapshots now use these values.

| Rotation                                                 |       Accepted DPS |        Current DPS |   Change |
| -------------------------------------------------------- | -----------------: | -----------------: | -------: |
| `bamboocutDust/dust-dummy-1-min-100pc`                   | 63125.513140949406 |  63499.66835014831 | +0.5927% |
| `bamboocutDust/dust-dummy-1-min`                         |  63328.31151211581 | 63703.630174113605 | +0.5927% |
| `bamboocutKite/dummy-1-min-infinite-vitality`            |  57451.30293458791 |  58069.99291541508 | +1.0769% |
| `bamboocutKite/dummy-1-min-iv-bp`                        | 62596.641810462184 |  62952.31877288379 | +0.5682% |
| `bamboocutWind/wind-dummy-1-min-infinite-vitality`       |  69226.94478501238 |  69642.61567669724 | +0.6004% |
| `bellstrikeSplendor/dummy-1-min-81-waves`                |  65623.09394740312 |  66123.69995113375 | +0.7629% |
| `bellstrikeUmbra/dummy-1-min-38-bb`                      |  79820.02675353442 |   81247.4031684037 | +1.7882% |
| `silkbindDeluge/dummy-1-min-regular-fire`                |  29793.61498851086 | 29977.584872077234 | +0.6175% |
| `silkbindDeluge/dummy-1-min-smolder`                     |  36654.94652217669 |  36880.48631845998 | +0.6153% |
| `silkbindDeluge/dummy-1-min-wts-team`                    |  38486.36615934393 | 38722.801991740074 | +0.6143% |
| `silkbindDeluge/dummy-1-min-wts`                         | 35965.542258448586 |  36186.63847937145 | +0.6147% |
| `silkbindWings/wings-dummy-1-min-dawnsun`                | 36219.849963928216 |  36423.74732400038 | +0.5629% |
| `silkbindWings/wings-dummy-1-min-jadebreaker`            |  49326.60872559312 | 49600.968893796395 | +0.5562% |
| `stonesplitMight/dummy-1-min`                            |  79486.75718449506 |   80140.3390419006 | +0.8223% |
| `stonesplitStrength/mixed-dummy-1-min-double-stab`       |  66653.62193112556 |  67017.06987142487 | +0.5453% |
| `stonesplitStrength/mixed-dummy-1-min`                   |  67395.58756016383 |  67762.68828283051 | +0.5447% |
| `stonesplitStrength/mixed-dummy-infinite-vitality-1-min` |   67759.9259617702 |  68130.15507253766 | +0.5464% |
| `stonesplitStrength/mixed-dummy-smolder-poet-1-min`      |  67943.77984410097 |  68316.11098675086 | +0.5480% |
| `stonesplitStrength/pure-dummy-1-min-infinite-vitality`  | 64908.049594465505 |  65445.18119214224 | +0.8275% |
| `stonesplitStrength/pure-dummy-1-min`                    |  62120.66959661327 |  62468.47502452412 | +0.5599% |

## Accepted: arsenal attack correction (2026-10-15)

All five arsenals now grant 148–297 raw attack instead of 131–263. The user approved the resulting twenty preset snapshots on October 15, 2026. DPS increases approximately 0.97–1.10%; all durations remain 60 seconds. Dust's default rotation changes from 63703.630174113605 to 64339.4070867324 DPS. Its 100% catch variant changes from 63499.66835014831 to 64132.747779063146 DPS.

The additional minimum attack caps Dust's martial-art damage-bonus and penetration conversions before an affix is added. Both bundled Dust rotations consequently value a maximum Bamboocut affix above a minimum affix at breakthroughs 17 and 18.

The optimized-versus-live comparison test compares DPS deltas to eight decimal places, matching its existing penetration comparison. These paths regroup floating-point operations; reconstructing total damage from DPS introduced a five-ULP discrepancy after the arsenal correction. The deterministic release snapshot guard remains unchanged at four ULPs.

## Accepted: Solo Level Enhancement and Arsenal progression (2026-10-17)

The accepted fixtures all select breakthrough 17. Arsenal now selects 131–263
raw attack there instead of the previously accepted fixed 148–297, matching the
normal Solo 17 export. This reverses the attack increase accepted on October 15
for those fixtures; Solo 18 retains 148–297. Enhancement attack and defense stay
at 240–480 and 120 at Solo 17; its HP increases from 30,210 to 40,070. Arsenal
also supplies its previously omitted 27,300 HP (31,700 at Solo 18). These HP
corrections pass through the common stat pipeline and can affect HP-dependent
mechanics. All durations remain 60 seconds. Rank-14 talents are unchanged.

The user approved all twenty results on October 17, 2026. The accepted snapshots now use the corrected Solo Level progression.

| Rotation                                               |       Accepted DPS |            New DPS |   Change |    Accepted damage |         New damage | Duration |
| ------------------------------------------------------ | -----------------: | -----------------: | -------: | -----------------: | -----------------: | -------- |
| bamboocutDust/dust-dummy-1-min                         |   64339.4070867324 | 63703.630174113605 | -0.9882% | 3860364.4252039436 | 3822217.8104468165 | 60 → 60  |
| bamboocutDust/dust-dummy-1-min-100pc                   | 64132.747779063146 |  63499.66835014831 | -0.9871% | 3847964.8667437886 | 3809980.1010088986 | 60 → 60  |
| bamboocutKite/dummy-1-min-infinite-vitality            | 58661.018408877804 |  58069.99291541508 | -1.0075% | 3519661.1045326684 |  3484199.574924905 | 60 → 60  |
| bamboocutKite/dummy-1-min-iv-bp                        |  63580.78529882886 |  62952.31877288379 | -0.9885% | 3814847.1179297315 | 3777139.1263730275 | 60 → 60  |
| bamboocutWind/wind-dummy-1-min-infinite-vitality       |  70364.27708536509 |  69642.61567669724 | -1.0256% | 4221856.6251219055 |  4178556.940601835 | 60 → 60  |
| bellstrikeSplendor/dummy-1-min-81-waves                |  66765.03228676677 |  66123.69995113375 | -0.9606% |  4005901.937206006 | 3967421.9970680247 | 60 → 60  |
| bellstrikeUmbra/dummy-1-min-38-bb                      |  82054.94788575095 |   81247.4031684037 | -0.9842% |  4923296.873145057 |  4874844.190104222 | 60 → 60  |
| silkbindDeluge/dummy-1-min-regular-fire                |  30305.53361364531 | 29972.305634679007 | -1.0996% | 1818332.0168187188 | 1798338.3380807405 | 60 → 60  |
| silkbindDeluge/dummy-1-min-smolder                     |  37286.60947114474 |  36873.94978161095 | -1.1067% |  2237196.568268684 |  2212436.986896657 | 60 → 60  |
| silkbindDeluge/dummy-1-min-wts                         |   36584.0573371089 | 36180.063544133074 | -1.1043% |  2195043.440226534 | 2170803.8126479844 | 60 → 60  |
| silkbindDeluge/dummy-1-min-wts-team                    |   39149.1318370525 | 38715.724661035245 | -1.1071% | 2348947.9102231497 | 2322943.4796621148 | 60 → 60  |
| silkbindWings/wings-dummy-1-min-dawnsun                |  36801.11222528141 |  36423.74732400038 | -1.0254% | 2208066.7335168845 |  2185424.839440023 | 60 → 60  |
| silkbindWings/wings-dummy-1-min-jadebreaker            | 50117.644204073214 | 49600.968893796395 | -1.0309% |  3007058.652244393 | 2976058.1336277835 | 60 → 60  |
| stonesplitMight/dummy-1-min                            |  80942.31111106317 |   80140.3390419006 | -0.9908% |   4856538.66666379 |  4808420.342514036 | 60 → 60  |
| stonesplitStrength/mixed-dummy-1-min                   |  68450.20165536168 |  67762.68828283051 | -1.0044% | 4107012.0993217006 |   4065761.29696983 | 60 → 60  |
| stonesplitStrength/mixed-dummy-1-min-double-stab       |  67697.63371836559 |  67017.06987142487 | -1.0053% | 4061858.0231019347 |  4021024.192285492 | 60 → 60  |
| stonesplitStrength/mixed-dummy-infinite-vitality-1-min |  68825.87877398261 |  68130.15507253766 | -1.0108% |  4129552.726438957 | 4087809.3043522593 | 60 → 60  |
| stonesplitStrength/mixed-dummy-smolder-poet-1-min      |   69015.3929252431 |  68316.11098675086 | -1.0132% | 4140923.5755145852 |  4098966.659205051 | 60 → 60  |
| stonesplitStrength/pure-dummy-1-min                    |  63110.35654269702 |  62468.47502452412 | -1.0171% | 3786621.3925618213 | 3748108.5014714473 | 60 → 60  |
| stonesplitStrength/pure-dummy-1-min-infinite-vitality  |  66124.73807374043 |  65445.18119214224 | -1.0277% |  3967484.284424426 | 3926710.8715285347 | 60 → 60  |

## Accepted: Mystic skill level 76 (2026-10-17)

Implemented offensive Mystic coefficients and flat attack bonuses now resolve
from source level 76 instead of 71, including the existing enlightened Smolder
and Dragon Head - Tide routes. This changes authored JSON only: hit multipliers,
cast and hit times, cooldowns, and effect mechanics are unchanged. Ghostly Steps
has identical values at both source levels. Combustion and Smolder DOT coefficients
use level 76 with their retained 0.0532 tick factor. The current damage formula
does not apply DOT flat bonuses. No runtime level-selection mechanism is added.

All twenty accepted fixtures remain at breakthrough 17. Mystic level is the
shared authored skill level, independent of that setting. Damage and DPS increase
in every preset; every duration remains 60 seconds. The user approved all twenty results on October 17, 2026; the accepted snapshots now use Mystic level 76.

| Rotation                                               |       Accepted DPS |            New DPS |  Change |    Accepted damage |         New damage | Duration |
| ------------------------------------------------------ | -----------------: | -----------------: | ------: | -----------------: | -----------------: | -------- |
| bamboocutDust/dust-dummy-1-min                         | 63703.630174113605 | 63734.250633261436 | 0.0481% | 3822217.8104468165 | 3824055.0379956863 | 60 → 60  |
| bamboocutDust/dust-dummy-1-min-100pc                   |  63499.66835014831 |  63530.30027333388 | 0.0482% | 3809980.1010088986 | 3811818.0164000327 | 60 → 60  |
| bamboocutKite/dummy-1-min-infinite-vitality            |  58069.99291541508 |  58100.60763869319 | 0.0527% |  3484199.574924905 | 3486036.4583215914 | 60 → 60  |
| bamboocutKite/dummy-1-min-iv-bp                        |  62952.31877288379 | 62981.141537984215 | 0.0458% | 3777139.1263730275 | 3778868.4922790527 | 60 → 60  |
| bamboocutWind/wind-dummy-1-min-infinite-vitality       |  69642.61567669724 |  69660.74696256213 | 0.0260% |  4178556.940601835 | 4179644.8177537285 | 60 → 60  |
| bellstrikeSplendor/dummy-1-min-81-waves                |  66123.69995113375 |  66144.19305033117 | 0.0310% | 3967421.9970680247 | 3968651.5830198703 | 60 → 60  |
| bellstrikeUmbra/dummy-1-min-38-bb                      |   81247.4031684037 |  81279.15623741267 | 0.0391% |  4874844.190104222 |   4876749.37424476 | 60 → 60  |
| silkbindDeluge/dummy-1-min-regular-fire                | 29972.305634679007 | 30047.698178324827 | 0.2515% | 1798338.3380807405 | 1802861.8906994895 | 60 → 60  |
| silkbindDeluge/dummy-1-min-smolder                     |  36873.94978161095 |  36963.91838572095 | 0.2440% |  2212436.986896657 |  2217835.103143257 | 60 → 60  |
| silkbindDeluge/dummy-1-min-wts                         | 36180.063544133074 |  36270.30696158508 | 0.2494% | 2170803.8126479844 |  2176218.417695105 | 60 → 60  |
| silkbindDeluge/dummy-1-min-wts-team                    | 38715.724661035245 |  38811.38525892662 | 0.2471% | 2322943.4796621148 |  2328683.115535597 | 60 → 60  |
| silkbindWings/wings-dummy-1-min-dawnsun                |  36423.74732400038 |  36450.29858359722 | 0.0729% |  2185424.839440023 | 2187017.9150158335 | 60 → 60  |
| silkbindWings/wings-dummy-1-min-jadebreaker            | 49600.968893796395 |  49626.86992889119 | 0.0522% | 2976058.1336277835 | 2977612.1957334713 | 60 → 60  |
| stonesplitMight/dummy-1-min                            |   80140.3390419006 |  80160.26931425251 | 0.0249% |  4808420.342514036 |   4809616.15885515 | 60 → 60  |
| stonesplitStrength/mixed-dummy-1-min                   |  67762.68828283051 |  67780.81295646731 | 0.0267% |   4065761.29696983 | 4066848.7773880386 | 60 → 60  |
| stonesplitStrength/mixed-dummy-1-min-double-stab       |  67017.06987142487 |  67034.95167411004 | 0.0267% |  4021024.192285492 |  4022097.100446602 | 60 → 60  |
| stonesplitStrength/mixed-dummy-infinite-vitality-1-min |  68130.15507253766 |   68160.4634521545 | 0.0445% | 4087809.3043522593 |   4089627.80712927 | 60 → 60  |
| stonesplitStrength/mixed-dummy-smolder-poet-1-min      |  68316.11098675086 |   68354.2559063995 | 0.0558% |  4098966.659205051 |  4101255.354383969 | 60 → 60  |
| stonesplitStrength/pure-dummy-1-min                    |  62468.47502452412 |  62489.58348841498 | 0.0338% | 3748108.5014714473 |  3749375.009304899 | 60 → 60  |
| stonesplitStrength/pure-dummy-1-min-infinite-vitality  |  65445.18119214224 | 65475.613410428676 | 0.0465% | 3926710.8715285347 | 3928536.8046257207 | 60 → 60  |

## Tailwind attack-value category correction (2026-10-19)

The user approved the corrected Wings results for release. Tailwind's base
buff, paired Fan talents, and Zephyr Whispers T6 now use the shared attribute
attack-value bonuses after Void conversion, matching Hawkwing. The paired 6%
and T6 6% contributions add to 12% instead of compounding.

| Rotation                                    |      Previous DPS |       Accepted DPS | Previous total damage | Accepted total damage |
| ------------------------------------------- | ----------------: | -----------------: | --------------------: | --------------------: |
| silkbindWings/wings-dummy-1-min-dawnsun     | 36450.29858359722 |  36434.99885039597 |    2187017.9150158335 |     2186099.931023758 |
| silkbindWings/wings-dummy-1-min-jadebreaker | 49626.86992889119 | 49620.402274184016 |    2977612.1957334713 |     2977224.136451041 |

Both durations remain 60 seconds. All other release fixtures are unchanged.

## Umbra Zenith resource (2026-10-19)

The user approved the 40/100 Zenith resource and revised 38-Blood-Burst rotation.
Zenith starts at 40 rather than five prepared buff stacks, and gains 20 per burst.
Smolder follows the first Sweep All so full Zenith extends it; the second Sweep
All wait is shortened to preserve River Flow and all 38 bursts.

The accepted `bellstrikeUmbra/dummy-1-min-38-bb` result changes from
81279.15623741267 to 79390.39767233716 DPS, and total damage from
4876749.37424476 to 4763423.860340229 over the same 60 seconds. Blood Burst
damage decreases by approximately 90610 as full-Zenith and buff alignment change;
Smolder decreases by approximately 27924 with 104 ticks instead of 112.
All other preset snapshots remain unchanged.

## Umbra action-modifier cache correction (2026-10-20)

The user approved the resource-predicate cache correction for release. Blood
Burst's full-Zenith guaranteed Affinity now follows the action's current resource
condition instead of reusing a cached result from the other side of its threshold.
This restores eligible guaranteed-Affinity hits and removes spurious bow/ring
comparison gains when Affinity is already capped.

| Breakthrough |      Previous DPS |       Accepted DPS | Previous total damage | Accepted total damage |
| ------------ | ----------------: | -----------------: | --------------------: | --------------------: |
| 18           |  93882.4712814389 |  95163.45897986703 |     5632948.276886335 |    5709807.5387920225 |
| 19           | 98795.44321255597 | 100119.09485414634 |     5927726.592753358 |     6007145.691248781 |

Both cases use `bellstrikeUmbra/dummy-1-min-38-bb` and retain their 60-second
duration. All other preset snapshots remain unchanged.

## Dust damage bonus categories (2026-10-21)

The user approved Soulbreak's move to Category 1, Burn and Bury's move to
base damage, Fragrant Song's 20% bonus on eligible Resonances, and Tang Melody's
HP restriction removal at T5. Settlement retains the shared replay adjustments.

| Rotation               | Breakthrough |      Previous DPS |      Accepted DPS | Previous total damage | Accepted total damage |
| ---------------------- | -----------: | ----------------: | ----------------: | --------------------: | --------------------: |
| dust-dummy-1-min-100pc |           18 | 75762.06418324591 | 75378.65890896872 |     4545723.850994755 |     4522719.534538123 |
| dust-dummy-1-min-100pc |           19 | 79184.49742802598 | 78781.63492472706 |     4751069.845681558 |     4726898.095483623 |
| dust-dummy-1-min       |           18 | 76001.99657216367 | 75645.22735018363 |      4560119.79432982 |     4538713.641011018 |
| dust-dummy-1-min       |           19 | 79435.57971811047 | 79060.62177416348 |     4766134.783086629 |     4743637.306449808 |

All durations remain 60 seconds; all other preset snapshots are unchanged.

## Reviewed damage bonus corrections (2026-10-21)

The user approved the multiplier audit corrections and these resulting snapshots.
Soul-Shaken joins Category 1, Cloudshear joins channel damage scales, and
Candlelight, Blade of Grass, and End of Gale T3 join Category 1. Tang Melody
uses direct martial-art-skill eligibility; Vulnerable grants 8% plus 10% HP
damage with zero Qi contribution under the selected layer-0 policy. Base Yi
River uses Category 1, early Museflow formula caps are enforced, Critical and
Affinity outcome factors are clamped, and Ripple corrections cover all supported
PvE targets. See damage-formula.md for the implemented scopes and remaining
stepped-talent and target-reduction limitations.

| Preset / breakthrough                          |       Previous DPS |       Accepted DPS | Previous total damage | Accepted total damage |
| ---------------------------------------------- | -----------------: | -----------------: | --------------------: | --------------------: |
| bamboocutDust/dust-dummy-1-min-100pc/18        |  75378.65890896872 |  75052.69588297587 |     4522719.534538123 |     4503161.752978552 |
| bamboocutDust/dust-dummy-1-min-100pc/19        |  78781.63492472706 |  78440.19900757818 |     4726898.095483623 |     4706411.940454691 |
| bamboocutDust/dust-dummy-1-min/18              |  75645.22735018363 |  75218.61406855253 |     4538713.641011018 |     4513116.844113152 |
| bamboocutDust/dust-dummy-1-min/19              |  79060.62177416348 |  78613.83531516723 |     4743637.306449808 |     4716830.118910034 |
| bellstrikeUmbra/dummy-1-min-38-bb/18           |  95163.45897986703 |  85334.27364913882 |    5709807.5387920225 |     5120056.418948329 |
| bellstrikeUmbra/dummy-1-min-38-bb/19           | 100119.09485414634 |  89769.16730002478 |     6007145.691248781 |     5386150.038001487 |
| silkbindWings/wings-dummy-1-min-dawnsun/18     | 43736.632758129155 | 43977.495233684975 |    2624197.9654877493 |    2638649.7140210983 |
| silkbindWings/wings-dummy-1-min-dawnsun/19     |   45787.3473306048 |  46034.37102098257 |    2747240.8398362882 |     2762062.261258954 |
| silkbindWings/wings-dummy-1-min-jadebreaker/18 | 59269.205061193956 | 59631.270792308605 |    3556152.3036716375 |    3577876.2475385163 |
| silkbindWings/wings-dummy-1-min-jadebreaker/19 |  62089.81204533403 | 62462.147083776756 |     3725388.722720042 |    3747728.8250266053 |
| stonesplitMight/dummy-1-min/18                 |  93998.91147957309 |  94833.29806850525 |    5639934.6887743855 |     5689997.884110315 |
| stonesplitMight/dummy-1-min/19                 |  99308.74329065508 |  100190.5834583792 |     5958524.597439305 |     6011435.007502752 |

All durations remain 60 seconds. Other preset snapshots are unchanged.

## Reviewed Umbra rotation endings (2026-10-21)

The user approved extending both dummy presets through their remaining in-battle
hits and adding the Dragon Head variant. Dummy 1 Min 39 BB retains the
`dummy-1-min-38-bb` internal ID so saved preset selections continue to resolve.
Its ending continues Special 1 into Second Track Slash [2 Casts, 1 Hit], Deflect,
and the in-battle portion of Inner Track Slash.

Dummy 1 Min 37 BB DH uses Special 2, Deflect, Special 1, Second Track Slash
[2 Casts, 1 Hit], and Deflect after the second flute. Its first two full
Sober Sorrow casts use the five-hit cancel; the last remains full. Dragon Head
hits during Exhausted, Smolder stays connected, and the final charge follow-up
lands at 59.73390950863632 seconds. The authored Qi break follows the final
Special 1 hit in the changed post-flute sequence. Both presets measure 60 seconds.

| Preset / breakthrough                   |      Previous DPS |      Accepted DPS | Previous total damage | Accepted total damage |
| --------------------------------------- | ----------------: | ----------------: | --------------------: | --------------------: |
| bellstrikeUmbra/dummy-1-min-37-bb-dh/18 |        New preset | 89702.39142504496 |            New preset |    5382143.4855026975 |
| bellstrikeUmbra/dummy-1-min-37-bb-dh/19 |        New preset | 94326.03108977214 |            New preset |     5659561.865386328 |
| bellstrikeUmbra/dummy-1-min-38-bb/18    | 85334.27364913882 |  87699.8570634879 |     5120056.418948329 |     5261991.423809274 |
| bellstrikeUmbra/dummy-1-min-38-bb/19    | 89769.16730002478 | 92262.43970756652 |     5386150.038001487 |     5535746.382453991 |

## Reviewed Umbra hit markers (2026-10-21)

The user accepted the October 21 14:51 export's hit timing corrections while
preserving cast and cancel durations. The opening charge hit starts battle
0.00099033 seconds earlier. In Dummy 1 Min 39 BB (`dummy-1-min-38-bb`), the final
Bleed tick consequently moves from 59.999569962636336 to 60.000560292636336
seconds and falls outside Battle End: 59 ticks remain instead of 60. Other
preset snapshots are unchanged, including the Dragon Head variant. Duration
remains 60 seconds.

| Preset / breakthrough                |      Previous DPS |      Accepted DPS | Previous total damage | Accepted total damage |
| ------------------------------------ | ----------------: | ----------------: | --------------------: | --------------------: |
| bellstrikeUmbra/dummy-1-min-38-bb/18 |  87699.8570634879 | 87569.14402156408 |     5261991.423809274 |     5254148.641293844 |
| bellstrikeUmbra/dummy-1-min-38-bb/19 | 92262.43970756652 | 92124.45752802271 |     5535746.382453991 |     5527467.451681362 |

## Accepted Deluge Ivorybloom builds (October 21, 2026)

The user accepted both new Ivorybloom builds for release. Sixteen additional
cases cover min/max gear on regular-fire, Smolder, solo WTS, and team WTS at
breakthroughs 18 and 19. These replace the selectable Rainwhisper presets,
not the existing Etherwrath default or its accepted snapshots. The accepted
builds retain Moonflare and the original Inner Ways, with affixes adjusted
for approximately 100% Effective Precision and 80% Effective Critical while
Ivorybloom's full-HP bonus is active.

All existing accepted cases remain unchanged. Exact DPS, total damage, and
duration are recorded in the snapshot JSON; all sixteen added cases last
60 seconds.

## Ivorybloom critical-heal retention, 2026-10-21

The user approved these sixteen snapshot updates after reviewing the DPS changes.
Ivorybloom now retains its four-piece bonuses for three seconds after critically
healing any recipient, refreshing on further critical heals. The full-HP route
remains active independently and never doubles the bonus. Expected calculations
track separate active/inactive refresh chances and expiration probabilities;
sampled runs use actual recipient outcomes.

All affected rotations last 60 seconds. Total damage therefore changes in the
same proportion as DPS. Other accepted cases remain unchanged within the guard.

| Snapshot                                                                 |       Previous DPS |       Accepted DPS |   Change |
| ------------------------------------------------------------------------ | -----------------: | -----------------: | -------: |
| `silkbindDeluge/dummy-1-min-regular-fire/deluge-fully-relayed-max-ib/18` | 34154.271108904621 | 34419.476600049267 | +0.7765% |
| `silkbindDeluge/dummy-1-min-regular-fire/deluge-fully-relayed-max-ib/19` | 36126.350932557201 | 36394.898919326319 | +0.7434% |
| `silkbindDeluge/dummy-1-min-regular-fire/deluge-fully-relayed-min-ib/18` | 34024.376017966533 | 34294.680172308152 | +0.7944% |
| `silkbindDeluge/dummy-1-min-regular-fire/deluge-fully-relayed-min-ib/19` | 35730.807140748620 | 36000.000433415174 | +0.7534% |
| `silkbindDeluge/dummy-1-min-smolder/deluge-fully-relayed-max-ib/18`      | 43788.954096832902 | 43844.295719366710 | +0.1264% |
| `silkbindDeluge/dummy-1-min-smolder/deluge-fully-relayed-max-ib/19`      | 46239.449019446925 | 46295.470572964128 | +0.1212% |
| `silkbindDeluge/dummy-1-min-smolder/deluge-fully-relayed-min-ib/18`      | 43683.101666054536 | 43739.554320807685 | +0.1292% |
| `silkbindDeluge/dummy-1-min-smolder/deluge-fully-relayed-min-ib/19`      | 45779.463487253292 | 45835.688006727702 | +0.1228% |
| `silkbindDeluge/dummy-1-min-wts-team/deluge-fully-relayed-max-ib/18`     | 49006.665014782695 | 49329.753525098415 | +0.6593% |
| `silkbindDeluge/dummy-1-min-wts-team/deluge-fully-relayed-max-ib/19`     | 51736.926212988343 | 52063.843777481867 | +0.6319% |
| `silkbindDeluge/dummy-1-min-wts-team/deluge-fully-relayed-min-ib/18`     | 48467.157855578545 | 48796.284414440073 | +0.6791% |
| `silkbindDeluge/dummy-1-min-wts-team/deluge-fully-relayed-min-ib/19`     | 49862.409659208381 | 50190.198179494218 | +0.6574% |
| `silkbindDeluge/dummy-1-min-wts/deluge-fully-relayed-max-ib/18`          | 44207.254618297433 | 44530.341973720002 | +0.7308% |
| `silkbindDeluge/dummy-1-min-wts/deluge-fully-relayed-max-ib/19`          | 46668.002105197767 | 46994.918602951031 | +0.7005% |
| `silkbindDeluge/dummy-1-min-wts/deluge-fully-relayed-min-ib/18`          | 43235.397874059483 | 43564.523359419632 | +0.7612% |
| `silkbindDeluge/dummy-1-min-wts/deluge-fully-relayed-min-ib/19`          | 45295.031911131497 | 45622.819362330840 | +0.7237% |

## Kite IV BP rotation acceptance (2026-10-22)

The user accepted the IV BP A5/A6 filler and the separate IV BP Dragon Head
rotation. Refresh only `bamboocutKite/dummy-1-min-iv-bp` and
`bamboocutKite/dummy-1-min-iv-bp-dh` across all five Kite builds at breakthroughs
18 and 19. Both rotations retain the 60-second battle cutoff, 40 ms ping,
and infinite Vitality.

IV BP completes A5/A6 after the late All Under Justice. This reduces the
Soaring cooldown wait from 1.262707s to 0.414707s without moving Q1 or changing
Soaring, exhaustion, or Vile End timing. Fully Relayed Min BP DPS changes from
75173.98480041238 to 76078.12616062301 at breakthrough 18 and from
78884.19443715914 to 79836.34235770653 at breakthrough 19.

IV BP DH uses complete gauntlet combos before one-hit Soaring breaks Qi at
44.447990s. Exhaustion applies after that hit and lasts until 54.447990s.
Vile End lands at 47.550111s, then Snaring Lash's Falcon resets its cooldown.
Dragon Head lands at 53.930111s while Exhausted is active. Sky Grasped and
Snaring Lash refill Heaven's Will for the final Vile End at 59.425111s.
All four Vile End casts land before battle end. Fully Relayed Min BP DPS is
79254.00654687747 at breakthrough 18 and 83138.63044461497 at breakthrough 19.
Gauntlet A5/A6 requires its combo opener; it cannot follow Vile End directly.

## Dragon Head Tide Abrasion acceptance (2026-10-23)

The user accepted unconditional zero Abrasion for Dragon Head Tide on every
path and the resulting six DPS increases. Durations remain 60 seconds. The
skill's `NoAbrasion` modifier removes its precision failures independently of
Deluge's Mystic Precision talent; other release fixtures are unchanged.

| Rotation / build                     | Breakthrough | Previous DPS      | Accepted DPS      |
| ------------------------------------ | ------------ | ----------------- | ----------------- |
| Kite IV BP DH / Fully Relayed Max BP | 18           | 75491.81772108369 | 75497.99991281683 |
| Kite IV BP DH / Fully Relayed Min BP | 18           | 78529.4908863814  | 78534.43712045073 |
| Umbra 37 BB DH / Full                | 18           | 91974.89335942702 | 92249.58624260272 |
| Umbra 37 BB DH / Full                | 19           | 96624.33911549249 | 96897.05539421894 |
| Umbra 37 BB DH / Fully Relayed       | 18           | 89702.39142504496 | 89969.71360581621 |
| Umbra 37 BB DH / Fully Relayed       | 19           | 94326.03108977214 | 94591.70122128044 |

## Dust opening-catch timing — initial review (October 23, 2026)

The user requested the exported Scarlet Spin timing update with 87 Resonance
hits in the 100% PC preset. Creation and its Resonance request now use separate
clocks; accepted catches use the normal/enhanced opening, and a deferred first
catch resolves once at the creation request if no Phantom existed at input.
Admitted throws complete their final catch after Flower Burial ends without
admitting another throw. This changes 100% PC Resonances from 84 to 87 and
Regular from 86 to 89. Direct Scarlet hits remain 84 and throw-start clocks,
Qi markers, coefficients, and 60-second durations are unchanged.

The following table records the initial twelve proposed values. The October 24
acceptance below supersedes these preliminary values with the final reviewed
working-tree results.

| Rotation / build / breakthrough                    |      Previous DPS |      Proposed DPS |   Change | Previous total damage | Proposed total damage |
| -------------------------------------------------- | ----------------: | ----------------: | -------: | --------------------: | --------------------: |
| `dust-dummy-1-min-100pc/dust-full-min/18`          |  77305.3868340634 | 78039.81467726089 | +0.9500% |     4638323.210043805 |     4682388.880635654 |
| `dust-dummy-1-min-100pc/dust-full-min/19`          | 81119.84030432547 | 81890.52934056774 | +0.9501% |    4867190.4182595275 |     4913431.760434064 |
| `dust-dummy-1-min-100pc/dust-fully-relayed-max/18` | 73156.42294133201 | 73865.51221524917 | +0.9693% |     4389385.376479921 |      4431930.73291495 |
| `dust-dummy-1-min-100pc/dust-fully-relayed-max/19` | 77054.66009997776 | 77800.93258543861 | +0.9685% |     4623279.605998665 |     4668055.955126316 |
| `dust-dummy-1-min-100pc/dust-fully-relayed-min/18` | 75052.69588297587 | 75778.37636077964 | +0.9669% |     4503161.752978552 |     4546702.581646779 |
| `dust-dummy-1-min-100pc/dust-fully-relayed-min/19` | 78440.19900757818 | 79197.27720519452 | +0.9652% |     4706411.940454691 |     4751836.632311671 |
| `dust-dummy-1-min/dust-full-min/18`                | 77588.88247245115 | 78379.82199171977 | +1.0194% |     4655332.948347069 |     4702789.319503186 |
| `dust-dummy-1-min/dust-full-min/19`                |  81419.2773617976 | 82248.82810563916 | +1.0189% |     4885156.641707856 |     4934929.686338349 |
| `dust-dummy-1-min/dust-fully-relayed-max/18`       | 73319.79848869996 | 74087.15533096775 | +1.0466% |     4399187.909321997 |     4445229.319858065 |
| `dust-dummy-1-min/dust-fully-relayed-max/19`       | 77227.28372145865 | 78034.42549369467 | +1.0452% |     4633637.023287519 |      4682065.52962168 |
| `dust-dummy-1-min/dust-fully-relayed-min/18`       | 75218.61406855253 | 75999.54241513587 | +1.0382% |     4513116.844113152 |     4559972.544908153 |
| `dust-dummy-1-min/dust-fully-relayed-min/19`       | 78613.83531516723 | 79428.13376215902 | +1.0358% |     4716830.118910034 |     4765688.025729542 |

## Toad cancel and Dust snapshot acceptance (October 24, 2026)

The user accepted the 108 reviewed snapshot changes: 96 cases across Bamboocut
Kite, Silkbind Wings, Stonesplit Might, and Stonesplit Strength following the
Leaping Toad cancel change from 1.25 to 1.15 seconds, plus twelve Dust cases
from the existing umbrella timing work. The accepted values are recorded in
`tests/snapshots/rotation-dps.json`; duration and healing remain unchanged.

Kite IV BP gains primarily because its final Vile Condemned End retains five
Disintegration stacks. Wings changes only slightly through Divinecraft Fire's
buff coverage. Snapshot acceptance does not resolve the separate Might Defense
and Wings Qi alignment checks, which still report three failures.

The new seven-arrow Bursting Nine variants do not replace existing preset skills
and therefore introduce no further snapshot changes.

## Strength mixed Mystic filler acceptance (October 25, 2026)

The ordinary Mixed, Double Stab, and Infinite Vitality presets replace selected
Tab/VC or LC/VC fillers with seven-arrow Bursting Nine 2 Shots and Leaping
Toad/Deflect. All fifteen Mo Blade charged casts and their thirty direct hits
remain inside the sixty-second battle; VC/Tab prerequisites are preserved.

The user accepted the current three rotations and all forty-two changed
build/rotation/breakthrough snapshots. The mixed builds improve at
both Solo levels. The mixed-full-min results are:

| Rotation          | Solo |      Previous DPS |      Accepted DPS |
| ----------------- | ---: | ----------------: | ----------------: |
| Ordinary Mixed    |   18 | 83603.73949081561 | 84127.29719152386 |
| Ordinary Mixed    |   19 |  87681.1597907847 | 88216.85282984885 |
| Double Stab       |   18 | 82810.64338264748 |  84465.2414247234 |
| Double Stab       |   19 | 86847.15082300674 | 88577.24794485883 |
| Infinite Vitality |   18 |   83882.128012811 |   84639.521220197 |
| Infinite Vitality |   19 |  87952.8985750452 | 88730.89572011077 |

The snapshot matrix also evaluates these mixed rotations with pure builds.
Those combinations improve about 1.07–1.12% for Double Stab but regress about
0.49–0.51% for Ordinary Mixed and 1.01–1.08% for Infinite Vitality. Pure rotations
are unchanged. The accepted snapshots include these pure-build combinations.

Repeated LC/VC filler alternatives, including redistribution toward Exhausted,
did not improve on the accepted Double Stab Mystic sequence while preserving all
fifteen Mo Blade charged casts. The accepted first filler retains Mo QQ/Tab/VC
before Bursting Nine 2 Shots [7 hits], Leaping Toad, and Deflect.

## Might and Wings timing repair acceptance (October 25, 2026)

The user approved restoring the first Might Defense hold from 0.260075 to
0.360075 seconds after the shorter Toad cancel. Defense again covers the
intended dummy attack pair. The four Might snapshots are accepted:

| Build                   | Solo |       Previous DPS |       Accepted DPS |
| ----------------------- | ---: | -----------------: | -----------------: |
| might-full-max          |   18 |  97412.27314402927 |  97489.05541713296 |
| might-fully-relayed-max |   18 |  94758.28707058546 |  94833.51884322167 |
| might-full-max          |   19 | 102902.85267662379 | 102984.18949757682 |
| might-fully-relayed-max |   19 | 100111.18345810732 | 100190.82379965615 |

Both Wings presets move their four fixed Qi threshold times earlier by 0.04,
0.06, 0.14, and 0.16 seconds to retain proportional depletion around the earlier
break and recovery. Wings DPS and all other snapshots are unchanged. These
repairs resolve the three alignment failures noted in the earlier acceptance.

## Strength Mixed rotation acceptance (October 27, 2026)

The user accepted the revised ordinary Mixed, Double Stab, and Infinite Vitality
rotations and their 42 build/rotation/breakthrough snapshots. Ordinary Mixed and
Infinite Vitality place Leaping Toad, Deflect, then seven-arrow Bursting Nine in
that order. Ordinary Mixed's third second-round charged strike now exhausts the
boss at about 32.169 seconds. Double Stab also exhausts on its third
second-round charged strike, at about 31.649 seconds; its second Flute stays
after the second charge so the last VC's linked hits land by 59.5 seconds.

| Rotation          | Solo |      Previous DPS |      Accepted DPS |
| ----------------- | ---: | ----------------: | ----------------: |
| Ordinary Mixed    |   18 | 83050.72376735933 | 83456.22794182469 |
| Ordinary Mixed    |   19 | 87135.74937051283 | 87516.29149668838 |
| Double Stab       |   18 | 83385.74968058772 | 83330.54058106004 |
| Double Stab       |   19 | 87493.15847002153 | 87388.11644673634 |
| Infinite Vitality |   18 |  83553.5962516165 | 83496.96156463119 |
| Infinite Vitality |   19 |  87640.3186069428 | 87580.53906814677 |

The table uses Mixed Full Min; the accepted snapshot matrix also includes the
pure-build combinations. Every reviewed case retains a sixty-second duration,
and no other preset snapshot changes.

## Strength Mixed Double Stab follow-up (October 27, 2026)

The user accepted the Double Stab sequence with Leaping Toad/Deflect/Bursting
Nine, LC/VC after the first Tab/VC, Heng Q before the late Heng Special, and a
final Tab/VC/LC. It retains fifteen charged casts and exhausts on the third
second-round strike at about 33.791 seconds. The last direct hit lands at about
59.851 seconds with Mixed Full Min at Solo 18 and 19.

| Solo |      Previous DPS |      Accepted DPS |
| ---: | ----------------: | ----------------: |
|   18 | 83330.54058106004 | 83664.47808757986 |
|   19 | 87388.11644673634 | 87742.55442362059 |

The Double Stab snapshots for its mixed and pure build combinations change
because the extra Deflect and revised filler order alter timing and damage.
Other preset rotations retain their previous snapshots.

## Dust final catch correction (October 27, 2026)

The user approved removing the Perfect Catch and its Resonance from the final
queued throw of each Scarlet Spin. Each cast retains fourteen throws and 28
direct hits. The three-cast 100% PC preset now has 84 Resonances, and the
regular preset has 86, including their Bubbles Resonances. The twelve Dust
snapshots for both rotations, three builds, and breakthroughs 18 and 19 were
updated after review. At breakthrough 18 with Dust Full Min, 100% PC changes
from 77037.10483776833 to 76324.02843243226 DPS and regular changes from
77418.34869882601 to 76699.5753785789 DPS. Duration remains 60 seconds.

## Local snapshot reconciliation (October 28, 2026)

The user accepted the 40 outstanding local Dust and Strength Mixed cases:
both Dust presets (12 build/level combinations), Ordinary Mixed (14), and
Mixed Infinite Vitality (14). These account for the Flower Burial catch and
Resonance cleanup, Ordinary Mixed filler/Qi alignment, and Infinite Vitality's
Toad/Deflect/Bursting Nine ordering described in the skill-data reference.

All 40 regenerated records exactly match the already-released snapshots at
`3da8c84`. Strength's acceptance was committed remotely in `dc310e3`, and Dust's
final-catch acceptance in `3da8c84`. The local branch had the combat changes but
retained older snapshots. GitHub deployment run `40541053926` passed its release
DPS snapshot check on October 27; this reconciliation fixes local divergence,
not a bypass of the deployment gate. The Jade resource-rate and shared cast-end
extensions leave all 222 preset DPS results unchanged.

## Jade initial release baselines (October 29, 2026)

The reviewed 60-second Jade rotation spends Blossoms with Unfading Flower and
refills to 100 before its next activation. The user selected Fully Relayed Max
as the default and requested a matching non-relayed Graduate build for release.
These six cases are new coverage; all existing accepted cases are unchanged.

| Build             | Breakthrough 18 DPS | Breakthrough 19 DPS |
| ----------------- | ------------------: | ------------------: |
| Fully Relayed Min |  53510.384995774904 |  56014.237630177675 |
| Fully Relayed Max |   54469.20256012464 |   57452.54104213089 |
| Graduate          |  55823.534181683666 |   58770.95973991257 |

Each duration is 60 seconds; total damage is DPS multiplied by 60.

## Jade projectile attunement acceptance (October 29, 2026)

The user approved replacing the inherited Snowparting armor attunements on all
Jade builds with Vernal Umbrella Frequent Projectile and tagging Unfading Flower
projectiles for that bonus. The six accepted DPS values below retain the
60-second rotation; other paths are unchanged.

| Build             | Breakthrough 18 DPS | Breakthrough 19 DPS |
| ----------------- | ------------------: | ------------------: |
| Fully Relayed Min |   61702.41845532281 |  64592.436968280206 |
| Fully Relayed Max |  62790.019462148346 |   66232.75025976947 |
| Graduate          |   64350.09308954911 |   67750.33082174494 |

## Jade charge-aware rotation acceptance (October 29, 2026)

The user approved the corrected Fan Q two-charge and Umbrella Q two-charge
(three with Blossom Barrage) capacities, Star Reacher refreshes from Flower's
Lingering Bone refresh, and the optimized Mystic filler sequence. Jadebreak
has full coverage. The opener establishes Mistwillow with Heavy/Light VC;
subsequent refills use Umbrella QQ and immediately activate Flower at 100 Blossoms.

| Build             | Breakthrough 18 DPS | Breakthrough 19 DPS |
| ----------------- | ------------------: | ------------------: |
| Fully Relayed Min |   78972.27981860402 |   82575.79698052563 |
| Fully Relayed Max |   80388.34332468435 |   84709.45536687472 |
| Graduate          |   82377.87206481808 |   86643.52449195577 |

All six cases remain 60 seconds; total damage is DPS multiplied by 60.
Other paths retain their accepted snapshots. Fan pursuit is excluded pending
confirmed complete cast/cancel timing.

## Sweep All Shattered Stone correction (November 9, 2026)

The user accepted the eight Umbra snapshot changes at breakthroughs 18 and 19
for both preset rotations and both builds. Spring Surge and River Flow Sweep All
hits now apply the refreshing 10-second Shattered Stone debuff, reducing Physical
Defense by 5%. DPS increases by 0.3351% to 0.3630%; durations remain unchanged.
All other preset results are unchanged. The global Umbra support selection stays
permanent and does not stack with rotation-applied Shattered Stone.

## Sweep All first-hit correction (November 11, 2026)

The one-hit cancel previously applied both hits' combined coefficients and flat
attack terms. It now applies the first hit's 40% share. All eight changed cases
are Umbra; other preset results are unchanged. Every duration remains 60 seconds.
The user accepted these results and requested commit and release on November 11, 2026. The eight Umbra snapshots now use the corrected values below.

| Rotation / build / breakthrough             |           Old DPS |           New DPS |   Old total damage |   New total damage |
| ------------------------------------------- | ----------------: | ----------------: | -----------------: | -----------------: |
| dummy-1-min-37-bb-dh/umbra-full/18          | 91606.61875425222 | 89696.21875727925 |  5496397.125255133 |  5381773.125436755 |
| dummy-1-min-37-bb-dh/umbra-full/19          | 96249.48898536773 | 94241.61756739173 | 5774969.3391220635 | 5654497.0540435035 |
| dummy-1-min-37-bb-dh/umbra-fully-relayed/18 | 89330.23617011528 | 87464.13072497067 |  5359814.170206917 |   5247847.84349824 |
| dummy-1-min-37-bb-dh/umbra-fully-relayed/19 |  93947.6518013201 | 91984.50622936967 |  5636859.108079206 |   5519070.37376218 |
| dummy-1-min-38-bb/umbra-full/18             | 89191.50813366375 | 87281.09240127429 |  5351490.488019825 |  5236865.544076458 |
| dummy-1-min-38-bb/umbra-full/19             | 93769.22179041995 | 91761.33399910489 |  5626153.307425197 |  5505680.039946293 |
| dummy-1-min-38-bb/umbra-fully-relayed/18    | 86951.68392583485 | 85085.56314200161 | 5217101.0355500905 |  5105133.788520097 |
| dummy-1-min-38-bb/umbra-fully-relayed/19    | 91502.32392136187 | 89539.16237299758 |  5490139.435281712 |  5372349.742379855 |

## Accepted Global 2.4 promotion (2026-11-14)

Global 2.4 now supplies Current definitions, including the shorter Dreamwrought
Bubbles release and the capped explicit Spring recovery. The retired preview is
no longer selectable. The user accepted the reported changes by requesting commit
and release after the comparison. Accepted snapshots now use these values.

The guard reports 176 changed cases and 42 retired cases at breakthrough 18/19.
[Individual before/after metrics and retired IDs](reports/global24-dps-review.json)
are retained for review. Report fields within the 4-ULP tolerance keep the accepted
value; all reported differences are copied from the guard output. Durations are
unchanged for the changed cases.

| Path     | DPS change range   | Affected behavior                                                                        |
| -------- | ------------------ | ---------------------------------------------------------------------------------------- |
| Dust     | +1.74% to +2.74%   | Fragrant Song target correction and faster Bubbles charge/release.                       |
| Kite     | +1.81% to +2.86%   | End charge timing, once-per-cast refund, and stacked T6 vulnerability.                   |
| Wind     | +2.27% to +2.36%   | Longer Bone Corrosion window and revised Light Attack bonuses.                           |
| Splendor | +13.50% to +13.59% | Sword Energy target correction, longer Jadeware/Endless Gale, and Peerless rules.        |
| Jade     | +2.61% to +8.87%   | NPC pursuit weights, Jadebreak target correction, penetration, and pursuit talent.       |
| Might    | +0.82% to +0.87%   | Mutually exclusive steady Constitution/Power talent conversions.                         |
| Strength | +7.95% to +14.58%  | Dread channel bonuses, Soul/Anxi behavior, faster Q/Slash, and replacement Mixed preset. |

The 42 retired cases belong to the three Mixed presets already hidden by the
preview. Their IDs remain recognized as former defaults for saved-rotation
migration. The one Mixed preset now uses the preview's Infinite Vitality sequence.
The reviewed snapshots were refreshed and the 42 retired cases removed.

## Jade pursuit rotation acceptance (November 14, 2026)

The user accepted the corrected Grounded and Hybrid sequences after the cancel
and cooldown audit, then requested commit and release. Only these two rotations'
36 build/tier cases are refreshed. Every duration remains 60 seconds.

Grounded increases from two pursuits to six, with five Windrider casts. It keeps
all seven Flower activations and their immediate Deflects. Peak/pursuit replaces
charged-light fillers and the former second Soaring Spin ending. The sixth
Flower's Deflect was restored during review; the earlier, higher search estimate
without it is not accepted. DPS increases by 3.7688–5.3929% across nine builds at
breakthroughs 18/19.

Hybrid increases from four pursuits to five and replaces its final
charged-light/Fan-Q/pursuit with Peak cancel/pursuit. It keeps six Flower
activations. The ending intentionally lets Jadebreak expire for the last
0.529994802s; the accepted calculation includes that coverage loss. DPS increases
by 0.4671–0.5718% across the same builds and tiers.

| Rotation / Fully Relayed Max / BT19 |           Old DPS |           New DPS |  Old total damage |   New total damage |
| ----------------------------------- | ----------------: | ----------------: | ----------------: | -----------------: |
| Grounded                            | 88011.19418598611 | 92703.46381355003 | 5280671.651159166 | 5562207.8288130015 |
| Hybrid                              | 84135.63691741215 | 84602.23270496307 | 5048138.215044729 |  5076133.962297784 |

All supported cases preserve immediate cancel follow-ups, pursuit's six-second
cooldown, Peak's shared twelve-second cooldown, and Fan Q's two sequential
charges. Neither rotation has automatic cooldown waits. Grounded's estimated Qi
thresholds now follow its later fourth-Flower break; this retiming leaves all 18
Grounded DPS values unchanged. The unreachable tail steps are removed. Flying,
the 30-second IV preset, skill coefficients, and cast clocks remain unchanged.

## Kite four-HW End rotation acceptance (November 14, 2026)

The user approved the corrected regular Infinite Vitality and BP rotations and
requested commit and release. Both now land four enhanced four-HW Ends, replacing
the former three enhanced Ends and final three-HW End. Every Mandate has a
preceding Declared; no independently repeated Mandates are accepted. The new
resource-generating finish preserves the two-stack vulnerability bonus for the
fourth End. See [Kite rotation review](kite-global24-rotation.md) for the sequences,
prerequisite checks, and latency limits.

Only these two rotations' twenty build/tier cases are refreshed. All durations
remain sixty seconds. Regular gains 3.7918–4.3349% and BP gains 1.7191–3.1681%
across five builds at breakthroughs 18/19. The BP Dragon Head preset is unchanged.

| Rotation / Fully Relayed Min / BT19 |           Old DPS |           New DPS |
| ----------------------------------- | ----------------: | ----------------: |
| Regular Infinite Vitality           | 73946.66292438935 | 76787.18707630887 |
| BP Infinite Vitality                | 82435.76041121784 | 83883.36299618313 |

## Strength rotation endings acceptance (November 14, 2026)

The user approved removing Mixed's unreachable final VC, adding a VC after
Pure's existing final Grave Frost, and committing and releasing these changes.
Mixed's removal changes no accepted damage. Pure's added VC and linked soldier
hits increase damage within the fixed sixty-second window at the baseline
40 ms ping. See [Strength rotation review](strength-global24-rotation.md) for
timings, the corrected Tab enable window, and the uninstalled spacing searches.

Only ordinary Pure's fourteen build/tier cases are refreshed: seven Strength
builds at breakthroughs 18/19. DPS increases by 2.7474–2.8249%; every duration
remains sixty seconds. Pure Infinite Vitality and all other snapshots are unchanged.

| Pure Fully Relayed Min |           Old DPS |           New DPS |  Old total damage |   New total damage |
| ---------------------- | ----------------: | ----------------: | ----------------: | -----------------: |
| BT18                   | 80057.71822870248 | 82318.25645277694 | 4803463.093722149 | 4939095.3871666165 |
| BT19                   | 84261.44610330438 | 86641.71613698362 | 5055686.766198263 |  5198502.968219018 |

## Strength enhanced soldier attunement acceptance (November 17, 2026)

The user accepted the temporary exclusion of enhanced Snowbreak Spring Anxi
soldier hits from Snowparting Varied Combo attunement Boost and requested release.
See the temporary exception in [skill data](skill-data.md) for its removal condition:
updated game data must support that the observed game bug is fixed.

Only twelve cases change: Pure and Pure Infinite Vitality with Pure Full Min,
Pure Fully Relayed Min and Pure Fully Relayed Max builds at Solo 18/19.
Pure loses 2.142–2.163% DPS; Pure Infinite Vitality loses 2.241–2.262%.
Every duration remains sixty seconds, so total damage changes proportionally.
The other 280 cases, including Mixed, remain unchanged.

| Rotation / Pure Fully Relayed Min / Solo 19 |      Accepted DPS |           New DPS | Accepted total damage |  New total damage |
| ------------------------------------------- | ----------------: | ----------------: | --------------------: | ----------------: |
| Pure                                        | 86641.71613698362 | 84777.89024553973 |     5198502.968219018 | 5086673.414732384 |
| Pure Infinite Vitality                      | 87155.87336560305 | 85195.95576459727 |     5229352.401936183 | 5111757.345875835 |

## Dust distant Waltz returns (November 18, 2026)

The user accepted the regular Dummy 1 Min correction and requested a Dust-only
release. Both returns at 9m use Cyclone Waltz [Return][No Hit], preserving cast
timing and Phantom Umbrella removal while removing their damage and associated
damage-triggered effects. Phantom Chime bonus damage has a separate breakdown
category. All durations remain 60 seconds; the 100% PC rotation is unchanged.

| Build             | BT  | Previous DPS      | Accepted DPS      |
| ----------------- | --- | ----------------- | ----------------- |
| Full Min          | 18  | 86970.4431015344  | 86614.85101461336 |
| Full Min          | 19  | 91383.77734808942 | 91009.74338967766 |
| Fully Relayed Max | 18  | 81536.48199988695 | 81222.11740441418 |
| Fully Relayed Max | 19  | 85994.02082397901 | 85662.43508254348 |
| Fully Relayed Min | 18  | 83685.26993989614 | 83363.83592025543 |
| Fully Relayed Min | 19  | 87571.44407882044 | 87235.20669433784 |

## Jade Grounded Toad sequence acceptance (November 26, 2026)

Grounded now lands seven five-hit Pursuits and retains seven Unfading Flower
activations. After the fourth Flower breaks Qi, full Fan Q enables a Pursuit.
Leaping Toad / Deflect and two charged Fan lights replace the draft Smolder–Poet
block. The first charged light cancels into Deflect and the second cancels into
Peak for another five-hit Pursuit.

The Toad sequence gains 0.0179–1.9533% DPS over the previously accepted Grounded
snapshots across nine builds at breakthroughs 18 and 19. The comparison uses
the current Power-roll gear on Fully Relayed Max BP and Graduate Short. All
eighteen cases retain a 60-second duration at 40 ms ping.

| Grounded / Fully Relayed Max / BT19 |               DPS |       Total damage |
| ----------------------------------- | ----------------: | -----------------: |
| Previously accepted                 | 92703.46381355003 | 5562207.8288130015 |
| Smolder–Poet draft                  | 94007.11431640391 |  5640426.858984235 |
| Accepted Toad sequence              | 94485.51705416893 |  5669131.023250136 |

## Jade Hybrid Pursuit sequence acceptance (November 26, 2026)

Hybrid increases from two to five five-hit Pursuits and retains one three-hit
Pursuit after the third Flower. It keeps both Spring Away holds and all six
Flower activations. Ranged Peak cancels enable the first Pursuit and the first
Pursuit during exhaustion. One-hit Dragon's Breath and Poet leave time for a
full Fan Q and another Windrider Pursuit during the fourth Flower window.

The approved sequence gains 1.6279–5.8563% DPS across the 18 Hybrid cases at
breakthroughs 18 and 19. All cases retain a 60-second duration and run at 40 ms
ping with no cooldown waits.

| Hybrid / Fully Relayed Max / BT19 |               DPS |      Total damage |
| --------------------------------- | ----------------: | ----------------: |
| Previously accepted               | 84602.23270496307 | 5076133.962297784 |
| Accepted Pursuit sequence         | 89509.98775983247 | 5370599.265589948 |
