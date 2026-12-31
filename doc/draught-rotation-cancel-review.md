# Draught heavy ping and dummy retiming

## Drifting Lanterns at 40 ms

Both presets open at 8 m and start the clock with Hero’s Blood after Peakfall misses. Follow Tipsylay directly with Primepick, then Whaledraft. The chain notation below counts Dragonquench stages between resets. Special means Hero’s Blood – Inebriate.

Ordinary disables dummy attacks. Open with Drifting Lanterns and Flute of the Tides. Use 4–4–3–Special–4 in each Deepdaze window for 84 heavy contacts. Both Bursting Nine volleys land at close range after the fourth Peakfall. Reveldrift restores Strayhunt before the final Drunkslay payout at 59.983 s.

BP uses Drifting Lanterns twice. Whaledraft dodges the first Lantern self-hit at 5.143 s. Ghostly Step – Umbra covers five dodges from 23.5 through 47.5 s, including Tipsylay at 47.5 s. Use 4–4–3–Special–4 first, 4–4–2–Special–4 twice, then 4–4–4–3–Special for 82 heavy contacts. The last payout lands at 59.967 s after Strayhunt expires, so it receives no Wildstride replay bonus. The simulation uses the modeled Tipsylay recovery after a dodge.

Both routes land all 44 enhanced Special contacts. The reviews below describe earlier presets.

## Earlier 40 ms presets with Deflect input latency

Both presets start at 8 m. Peakfall misses before Hero’s Blood opens combat. Ordinary uses Reveldrift Cancel, Deflect and a 60 ms delay before Nightwick. Successful Deflect catches the 5.5 s attack and funds the second Flute. Wait 350 ms before the second Peakfall to keep the second heavy sequence inside Deepdaze. BP uses Realmplay and a 45 ms delay instead, catching the first attack during Nightwick’s follow-up. The ordinary file is now `draught-dummy-1-min.json`. Saved selections using the former 10ms suffix resolve to this preset.

In both routes use 4–4–2–Special–4 in all four windows. Cancel both final Whaledrafts at 315 ms with Deflect. After the fourth chain, use Reveldrift Cancel and Deflect so Deepdaze expires before ordinary Hero’s Blood. The 80 heavy hits and 44 enhanced Special hits retain the damage bonus. Keep 215 ms after the second Flute’s Deflect. Ghostly Step covers the attacks at 23.5, 29.5, 35.5, 41.5 and 47.5 s. All three Drunkslay payouts retain Wildstride and Strayhunt. The last lands at 59.869 s, leaving 131 ms before Battle End.

At BT19 with Fire-Poison and Wraithstrike, the first exhaustion begins at 25.342 s for Fully Relayed Min and 25.369 s for Fully Relayed Min BP. Both reach 29.99% again at 53.901 s. Ordinary exhausts the dummy again at 59.870 s. The timing reviews below predate Deflect input latency.

## 40 ms dummy presets (18 December 2026)

At BT19 with Fire-Poison and Wraithstrike, both 40 ms presets score 60 seconds against an attacking dummy. Both start at full HP, so neither can use medicine before the fight. Both cancel the opening Flute with 200 ms of Defense. Setup takes 1.568 s for ordinary and 2.220 s for BP. Both land all 44 enhanced Special contacts. Ghostly Step – Umbra catches five attacks from 23.5 through 47.5 s. The second Flute spends 50 of 51.13 Vitality.

Each payout has both Wildstride and Strayhunt. Both presets settle the last Drunkslay at 59.654 s, leaving 346 ms before Battle End.

Fully Relayed Min starts 6 m away. After Flute and Defense, open with Hero’s Blood, both Nightwick skills and an immediate Whaledraft. Deflect at 315 ms, use Reveldrift Cancel and Deflect, then enhanced Peakfall, Castlink and another Whaledraft. Follow 4–4–2–Special–4 with both Nightwick skills before the first Drunkslay payout. Cancel the next drink with a successful Deflect at 17.5 s to fund the second Flute. The first payout lands at 18.001 s. Repeat 4–4–2–Special–4 twice, then use the same fourth window as BP for 80 heavy contacts overall.

Use the BP preset with Breaking Point. The ordinary opener misses the 5.5 s activation. BP uses 4–4–3–Special–4 in the first window, 4–4–2–Special–4 in the next two and Special–4–4–2–Reveldrift–4 in the fourth, for 81 heavy contacts. After the first Whaledraft, use Reveldrift and Realmplay. Wait 45 ms, then use Tipsylay, Primepick and Whaledraft in succession. Cancel the second Whaledraft at 315 ms, the next ordinary Hero's Blood after its second hit, and the following two Whaledrafts at 315 ms with Deflect.

Only BP waits 45 ms after the 23.5 s dodge. The first break occurs at 25.182 s for ordinary and 25.425 s for BP. Cast the second Flute at 31.245 s, then Deflect and wait 360 ms for ordinary or 375 ms for BP before Peakfall. This puts the first ripple at 35.070 s inside Exhausted for both presets. The 35.310 s Fire tick also lands during Exhausted for BP and refreshes Disintegration. Cancel the final Whaledraft at 315 ms with Deflect and open the fourth Deepdaze with the enhanced Special. After two full chains and two more heavies, use Reveldrift and Deflect to refresh Strayhunt before the last chain. The final heavy lands 113 ms before Deepdaze expires.

Fully Relayed Min scores 103,962.23 DPS and Fully Relayed Min BP scores 105,504.07 DPS.

The timing comparisons below are historical.

## Previous behavior (15 November 2026)

Inebriate Heavy 1–4 and Heavy 4 [Cancel] ignore ping. Both surviving one-minute presets use 25 ms for other inputs and omit ping from their display names. The former 40 ms rotation was removed; the surviving non-BP preset retains its `draught-dummy-1-min-10ms` ID for stored preset references. Both presets retain all 80 heavy contacts and 44 enhanced Special contacts inside Deepdaze, and all three Drunkslay payouts land before 60 seconds. The final payouts occur at 59.877488 s (ordinary) and 59.765983 s (BP). BP dodge procs occur at 5.5, 23.5 and 53.5 s; Umbra dodges occur at 35.5 and 53.5 s. Authored Qi threshold times follow each preset's updated break timing. DPS snapshots remain unchanged pending review: at BT18 with Full Max BP, ordinary DPS changes from 87653.214569 to 87741.865256, while BP changes from 94729.388239 to 94054.607999. Heavy latency removal, 25 ms non-heavy inputs, shifted Qi thresholds and changed BP dodge proc timing alter damage and buff overlap. The comparisons below are historical and predate this correction.

Deepdaze Heavy 1–4 and Heavy 4 [Cancel] now use the shared ordered-input latency. Their former ignorePing exemptions are removed following the user's 9 November 2026 decision. At 40ms ping each heavy start is delayed by 0.04s; acceleration changes animation and hit clocks, without scaling this input gap. Both full and cancel Heavy 4 retain their existing speed-stack behavior.

## One-minute ordinary preset

Each Deepdaze window uses **4–4–4–Special**: three complete four-stage heavy chains, with Deflect after every Heavy 4 cancel, then enhanced Hero's Blood. Q [Cancel] / Deflect follows Special. The 48 heavy casts produce 72 heavy contacts; all 44 enhanced Special contacts remain inside Deepdaze. The final ordinary Special lands its Drunkslay payout at 59.675180s. Its damage fits the 60s battle cutoff; full final recovery would end at 60.075090s.

The 60-second production calculation compared all 256 combinations of four window shapes: 4–4–4–Special, 4–4–2–Special–4, 4–4–3–Special–3, and 4–4–3–Special–4. Candidates must retain all 44 enhanced Special hits during Deepdaze, start all enhanced heavies during Deepdaze, and start ordinary Special outside Deepdaze. 218 candidates satisfy these conditions. On Fully Relayed Min at BT18, all four windows using twelve casts wins at 83972.052511 DPS; the next eligible combination reaches only 82583.398254. Longer blocks lose the final ordinary Special / Drunkslay payout before the cutoff. Fixed Qi threshold times follow the attached break's new timing.

## Earlier 40 ms attacking-dummy BP evaluation

The shipped BP preset now uses 10 ms. The BP results below describe the preceding 40 ms configuration.

Every Deepdaze window retains **twelve heavy casts**, producing 72 heavy contacts and retaining all 44 Special contacts. A reduced-heavy draft was rejected by the user: BP must not sacrifice heavy casts below twelve per window. The ordinary preset remains the stronger default Min setup at the measured tuning point.

The opening 0.35s delay enables BP at 5.5s. A single manual Dodge follows the first full heavy chain of window three and enables BP at 35.5s. Requests targeting 23.5s and 53.5s are removed because the full heavy blocks miss their admission windows and would wait for later attacks, disrupting the subsequent Deepdaze sequence. This preserves all four heavy blocks while accepting two BP activations instead of three.

Ghostly Step - Umbra is removed because the twelve-cast route has only 39.260459 Vitality at its former activation point, below its 40 cost. The former higher DPS result with it was resource-infeasible and is not accepted. The final Q / Deflect refresh is omitted because Strayhunt from window three remains active. An expiry wait admits the final ordinary Special after Deepdaze ends, settling Drunkslay at 59.808537s.

## Source and verification

Reveldrift 20503101 and enhanced Hero's Blood 20503106 both have native priority 2. Reveldrift's ordinary MOVEPOST gate is 1.1s; its explicit early allowlist at 0.63s names Realmplay 20503102. Its second damage contact at 0.401941710s is not permission to chain directly into enhanced Special. Source: the pinned November 9 Normal skill export and the datamine project's original skills / AL.skill.shuangdao records; cancellation-state interpretation is recorded in that project's notes/skill-state-timing.md.

Production-pipeline probes cover both rotations, all eight builds and BT18–25. They retain 44 Deepdaze Special contacts, all 72 heavy contacts, and three nonzero Drunkslay payouts before 60 seconds. Every ordinary Special starts outside Deepdaze. A focused timing regression covers all five stage definitions at 40ms and 150ms: each ordered input accumulates one unscaled latency gap without changing its relative animation or hit times.

## Historical 40 ms comparison

The table compares the former no-heavy-ping baselines with the initial 40 ms candidates. The release snapshots cover the default 40 ms preset and both 10 ms presets, including the final Umbra BP route. All cases below retain a 60-second duration. The combined numerical changes are caused by heavy input latency, legal Q / Deflect follow-ups, changed heavy counts, shifted buff/Exhausted timing, and the retimed BP dodge responses / removed unaffordable Umbra.

| Rotation               | Build                        | BT  | Accepted DPS  | New DPS      | Change   | Accepted damage | New damage     |
| ---------------------- | ---------------------------- | --- | ------------- | ------------ | -------- | --------------- | -------------- |
| draught-dummy-1-min    | draught-full-max-bp          | 18  | 87118.481080  | 83051.291201 | -4.669%  | 5227108.864814  | 4983077.472082 |
| draught-dummy-1-min    | draught-full-max-bp          | 19  | 91603.653437  | 87322.928836 | -4.673%  | 5496219.206201  | 5239375.730164 |
| draught-dummy-1-min-bp | draught-full-max-bp          | 18  | 93647.782158  | 83640.246554 | -10.686% | 5618866.929484  | 5018414.793267 |
| draught-dummy-1-min-bp | draught-full-max-bp          | 19  | 98436.236584  | 87933.201278 | -10.670% | 5906174.195064  | 5275992.076673 |
| draught-dummy-1-min    | draught-full-max             | 18  | 86651.966984  | 82110.272292 | -5.241%  | 5199118.019051  | 4926616.337519 |
| draught-dummy-1-min    | draught-full-max             | 19  | 91400.726262  | 86608.604032 | -5.243%  | 5484043.575737  | 5196516.241929 |
| draught-dummy-1-min-bp | draught-full-max             | 18  | 88770.536161  | 81181.743548 | -8.549%  | 5326232.169641  | 4870904.612885 |
| draught-dummy-1-min-bp | draught-full-max             | 19  | 93627.770439  | 85629.073999 | -8.543%  | 5617666.226349  | 5137744.439918 |
| draught-dummy-1-min    | draught-full-min-bp          | 18  | 89972.882544  | 85760.321559 | -4.682%  | 5398372.952668  | 5145619.293529 |
| draught-dummy-1-min    | draught-full-min-bp          | 19  | 93961.072880  | 89557.416138 | -4.687%  | 5637664.372822  | 5373444.968277 |
| draught-dummy-1-min-bp | draught-full-min-bp          | 18  | 96642.199612  | 86343.466899 | -10.657% | 5798531.976705  | 5180608.013967 |
| draught-dummy-1-min-bp | draught-full-min-bp          | 19  | 100892.070628 | 90157.277499 | -10.640% | 6053524.237661  | 5409436.649915 |
| draught-dummy-1-min    | draught-full-min             | 18  | 91804.336012  | 86994.150764 | -5.240%  | 5508260.160718  | 5219649.045832 |
| draught-dummy-1-min    | draught-full-min             | 19  | 96159.813588  | 91119.524958 | -5.242%  | 5769588.815256  | 5467171.497491 |
| draught-dummy-1-min-bp | draught-full-min             | 18  | 93832.648482  | 86021.122753 | -8.325%  | 5629958.908923  | 5161267.365161 |
| draught-dummy-1-min-bp | draught-full-min             | 19  | 98275.679645  | 90100.164591 | -8.319%  | 5896540.778686  | 5406009.875437 |
| draught-dummy-1-min    | draught-fully-relayed-max-bp | 18  | 84243.349098  | 80308.569691 | -4.671%  | 5054600.945856  | 4818514.181478 |
| draught-dummy-1-min    | draught-fully-relayed-max-bp | 19  | 88725.796310  | 84578.064333 | -4.675%  | 5323547.778629  | 5074683.859959 |
| draught-dummy-1-min-bp | draught-fully-relayed-max-bp | 18  | 90579.766164  | 80873.110427 | -10.716% | 5434785.969855  | 4852386.625639 |
| draught-dummy-1-min-bp | draught-fully-relayed-max-bp | 19  | 95370.141330  | 85164.549858 | -10.701% | 5722208.479806  | 5109872.991470 |
| draught-dummy-1-min    | draught-fully-relayed-max    | 18  | 84097.253129  | 79690.677702 | -5.240%  | 5045835.187750  | 4781440.662105 |
| draught-dummy-1-min    | draught-fully-relayed-max    | 19  | 89144.695416  | 84471.403110 | -5.242%  | 5348681.724950  | 5068284.186591 |
| draught-dummy-1-min-bp | draught-fully-relayed-max    | 18  | 86192.150913  | 78789.598349 | -8.588%  | 5171529.054764  | 4727375.900940 |
| draught-dummy-1-min-bp | draught-fully-relayed-max    | 19  | 91356.480750  | 83515.916740 | -8.582%  | 5481388.845025  | 5010955.004402 |
| draught-dummy-1-min    | draught-fully-relayed-min-bp | 18  | 85940.768022  | 81913.396039 | -4.686%  | 5156446.081296  | 4914803.762352 |
| draught-dummy-1-min    | draught-fully-relayed-min-bp | 19  | 90742.123641  | 86488.374055 | -4.688%  | 5444527.418472  | 5189302.443324 |
| draught-dummy-1-min-bp | draught-fully-relayed-min-bp | 18  | 92307.267704  | 82455.411347 | -10.673% | 5538436.062254  | 4947324.680815 |
| draught-dummy-1-min-bp | draught-fully-relayed-min-bp | 19  | 97466.481703  | 87064.341497 | -10.673% | 5847988.902205  | 5223860.489812 |
| draught-dummy-1-min    | draught-fully-relayed-min    | 18  | 88614.874206  | 83972.052511 | -5.239%  | 5316892.452373  | 5038323.150650 |
| draught-dummy-1-min    | draught-fully-relayed-min    | 19  | 93037.591108  | 88160.973627 | -5.242%  | 5582255.466492  | 5289658.417591 |
| draught-dummy-1-min-bp | draught-fully-relayed-min    | 18  | 90607.251724  | 83032.721080 | -8.360%  | 5436435.103442  | 4981963.264787 |
| draught-dummy-1-min-bp | draught-fully-relayed-min    | 19  | 95120.509704  | 87174.524824 | -8.354%  | 5707230.582259  | 5230471.489423 |

## Full-length comparison (without a one-minute cutoff)

The earlier comparison used each full authored rotation through final recovery, at 40ms per heavy on Fully Relayed Min. It remains useful when selecting a different preset duration; it does not determine the one-minute winner.

| Uniform pattern | Full duration | BT18 DPS     | BT25 DPS      |
| --------------- | ------------- | ------------ | ------------- |
| 4–4–4–Special   | 60.075090s    | 83867.092179 | 138362.989267 |
| 4–4–2–Special–4 | 62.967398s    | 84389.266439 | 139268.998229 |
| 4–4–3–Special–4 | 64.450475s    | 83697.203705 | 138142.913090 |
| 4–4–4–2–Special | 63.739090s    | 83302.332302 | 137475.695374 |

Without the cutoff, 2+4 has about 0.62% higher BT18 DPS than three full chains. With the cutoff, the final payout makes three full chains the better one-minute choice.
