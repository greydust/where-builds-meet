# Build optimization targets

Use the target rotation to compare affixes, Inner Ways and gear sets for a preset build. Hold the rotation fixed and compare DPS on the same server and breakthrough. For the inverse choice of which build to use when drafting a rotation, see [Dummy rotation search constraints](rotation-search-constraints.md).

Each row covers the listed build IDs in the indicated path directory. Resolve IDs under `data/build` and `data/rotation` for Global or `data/cn/build` and `data/cn/rotation` for CN. The empty starter has no target. When a rotation name changes, follow the ID.

## Comparison rules for all paths

Optimize Global presets at BT19, except for Stonesplit Ascent at BT20. Optimize all CN presets at BT26. Leave gear tiers and bow/ring overrides outside the target unchanged. Follow any additional constraints in the path's section.

1. Record the original preset's DPS on its target rotation. Keep the rotation and external buffs fixed throughout the comparison.
2. Try different Inner Way combinations. Always compare the original lineup, T6 Breaking Point and T6 Echoes of Oblivion. For a direct comparison, swap Breaking Point and Echoes of Oblivion in the same slot while keeping the other three Inner Ways and gear unchanged.
3. Retune affixes for each lineup, including the original. Compare combinations of weapon, armor and bow/ring sets available to the path and equipped martial arts. Preserve the preset's attack focus, relay status and any defining Inner Way or set when recommending changes. Report alternatives that change the build's identity separately.
4. Rebuild the combat timeline for each Inner Way or set change. Compare the best eligible combinations against the original preset at the same breakthrough.

## Bellstrike Splendor

| Build             | Build ID                 | Global target                                 | CN target                                     |
| ----------------- | ------------------------ | --------------------------------------------- | --------------------------------------------- |
| Full Max          | `splendor-full`          | Dummy 1 Min 84 Waves (`dummy-1-min-84-waves`) | Dummy 1 Min 87 Waves (`dummy-1-min-84-waves`) |
| Fully Relayed Max | `splendor-fully-relayed` | Dummy 1 Min 84 Waves (`dummy-1-min-84-waves`) | Dummy 1 Min 87 Waves (`dummy-1-min-84-waves`) |

## Bellstrike Umbra

| Build                    | Build ID                         | Global target                     | CN target                         |
| ------------------------ | -------------------------------- | --------------------------------- | --------------------------------- |
| Full Max Mystic          | `umbra-full-max-mystic`          | 37 BB DH (`dummy-1-min-37-bb-dh`) | 39 BB DH (`dummy-1-min-37-bb-dh`) |
| Full Max                 | `umbra-full`                     | 40 BB (`dummy-1-min-38-bb`)       | 41 BB (`dummy-1-min-38-bb`)       |
| Fully Relayed Max Mystic | `umbra-fully-relayed-max-mystic` | 37 BB DH (`dummy-1-min-37-bb-dh`) | 39 BB DH (`dummy-1-min-37-bb-dh`) |
| Fully Relayed Max        | `umbra-fully-relayed`            | 40 BB (`dummy-1-min-38-bb`)       | 41 BB (`dummy-1-min-38-bb`)       |

## Bellstrike Bolt

| Build                      | Build ID                      | Global target                    | CN target                        |
| -------------------------- | ----------------------------- | -------------------------------- | -------------------------------- |
| Full Max Hawkwing          | `bolt-full-hawkwing`          | Dummy 1 Min (`bolt-dummy-1-min`) | Dummy 1 Min (`bolt-dummy-1-min`) |
| Full Max                   | `bolt-full`                   | Dummy 1 Min (`bolt-dummy-1-min`) | Dummy 1 Min (`bolt-dummy-1-min`) |
| Fully Relayed Max Hawkwing | `bolt-fully-relayed-hawkwing` | Dummy 1 Min (`bolt-dummy-1-min`) | Dummy 1 Min (`bolt-dummy-1-min`) |
| Fully Relayed Max          | `bolt-fully-relayed`          | Dummy 1 Min (`bolt-dummy-1-min`) | Dummy 1 Min (`bolt-dummy-1-min`) |

## Stonesplit Ascent

| Build             | Build ID                   | Global target                      | CN target                          |
| ----------------- | -------------------------- | ---------------------------------- | ---------------------------------- |
| Full Min          | `ascent-full-min`          | Dummy 1 Min (`ascent-dummy-1-min`) | Dummy 1 Min (`ascent-dummy-1-min`) |
| Full Max          | `ascent-full`              | Dummy 1 Min (`ascent-dummy-1-min`) | Dummy 1 Min (`ascent-dummy-1-min`) |
| Fully Relayed Min | `ascent-fully-relayed-min` | Dummy 1 Min (`ascent-dummy-1-min`) | Dummy 1 Min (`ascent-dummy-1-min`) |
| Fully Relayed Max | `ascent-fully-relayed`     | Dummy 1 Min (`ascent-dummy-1-min`) | Dummy 1 Min (`ascent-dummy-1-min`) |

## Stonesplit Might

| Build             | Build ID                  | Global target               | CN target                   |
| ----------------- | ------------------------- | --------------------------- | --------------------------- |
| Full Max          | `might-full-max`          | Dummy 1 Min (`dummy-1-min`) | Dummy 1 Min (`dummy-1-min`) |
| Fully Relayed Max | `might-fully-relayed-max` | Dummy 1 Min (`dummy-1-min`) | Dummy 1 Min (`dummy-1-min`) |

## Stonesplit Strength

| Build                          | Build ID                         | Global target                                  | CN target                                      |
| ------------------------------ | -------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| Mixed Full Min                 | `mixed-full-min`                 | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) |
| Mixed Fully Relayed Double Min | `mixed-fully-relayed-double-min` | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) |
| Mixed Fully Relayed Max        | `mixed-fully-relayed-max`        | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) |
| Mixed Fully Relayed Min        | `mixed-fully-relayed-min`        | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) | Mixed Dummy 1 Min (`mixed-dummy-1-min-finite`) |
| Pure Full Min                  | `pure-full-min`                  | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       |
| Pure Fully Relayed Min         | `pure-fully-relayed-min`         | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       |
| Pure Fully Relayed Max         | `pure-fully-relayed-max`         | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       |
| Pure Fully Relayed Max EW      | `pure-fully-relayed-max-ew`      | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       |
| Pure Fully Relayed Min EW      | `pure-fully-relayed-min-ew`      | Pure Dummy 1 Min (`pure-dummy-1-min-ew`)       | No preset                                      |

## Silkbind Jade

Dodge builds target Perfect Dodge opportunities. Compare Breaking Point and Echoes of Oblivion for that slot, keeping the other three Inner Ways fixed. Preserve the Mystic focus for the 30-second builds and Thunderous Bloom for TB builds. The original build IDs remain unchanged.

| Build                          | Build ID                    | Global target                                  | CN target                                      |
| ------------------------------ | --------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| Fully Relayed Max Dodge        | `jade-bp-max`               | Grounded Dummy 1 Min (`jade-grounded`)         | Grounded Dummy 1 Min (`jade-grounded`)         |
| Fully Relayed Min Dodge        | `jade-bp-min`               | Grounded Dummy 1 Min (`jade-grounded`)         | Grounded Dummy 1 Min (`jade-grounded`)         |
| Full Max Dodge                 | `jade-full-bp`              | Grounded Dummy 1 Min (`jade-grounded`)         | Grounded Dummy 1 Min (`jade-grounded`)         |
| Fully Relayed Max Dodge Mystic | `jade-fully-relayed-max-bp` | Grounded Dummy 30 Sec IV (`jade-three-rounds`) | Grounded Dummy 30 Sec IV (`jade-three-rounds`) |
| Fully Relayed Min Dodge Mystic | `jade-fully-relayed-min-bp` | Grounded Dummy 30 Sec IV (`jade-three-rounds`) | Grounded Dummy 30 Sec IV (`jade-three-rounds`) |
| Full Max Dodge Mystic          | `jade-graduate-short`       | Grounded Dummy 30 Sec IV (`jade-three-rounds`) | Grounded Dummy 30 Sec IV (`jade-three-rounds`) |
| Fully Relayed Max TB           | `jade-fully-relayed-max`    | Grounded Dummy 1 Min (`jade-grounded`)         | Grounded Dummy 1 Min (`jade-grounded`)         |
| Fully Relayed Min TB           | `jade-fully-relayed-min`    | Grounded Dummy 1 Min (`jade-grounded`)         | Grounded Dummy 1 Min (`jade-grounded`)         |
| Full Max TB                    | `jade-graduate`             | Grounded Dummy 1 Min (`jade-grounded`)         | Grounded Dummy 1 Min (`jade-grounded`)         |

## Silkbind Deluge

Max Affinity maximizes Smolder DPS without healing or Qi Blade requirements. For every other Deluge build, maximize normal WTS Team DPS among candidates that pass all checks below.

1. Freeze the original preset before tuning. Compare each candidate against that same original on the same server, breakthrough, rotation and setup. Check WTS Team and solo WTS separately at each target breakthrough.
2. Run both builds with 60%, 65%, 70%, 75%, 80%, 85%, 90%, 95% and 100% of overhealing available to World to Sword. Set [`timeline.benchmarkOverhealRatio`](damage-formula.md) to the corresponding decimal ratio and rebuild the combat timeline for every run. These scenarios model reduced overhealing without changing the amount healed.
3. In each scenario, require at least as many Qi Blade hits as the original preset at that same percentage. Require `candidate HPS >= 0.95 × original HPS` using unrounded values. Follow the [Deluge Vitality rule](rotation-search-constraints.md) for all builds, including Max Affinity. Check the maximum available Vitality before each spend to allow feasible Yield sequences. Score with normal Yield probabilities and the simulator's deficit penalty.
4. Reject any candidate that fails a single comparison. Rank the remaining candidates by WTS Team DPS at 100% overhealing. Extra hits in one scenario cannot offset missing hits in another.

Run the benchmark from the repository root with Node 24. Pass the server, build ID and Git revision containing the original preset. For example, to compare a working CN build with its committed version, run

```sh
node script/probe/benchmark-deluge-wts.mjs CN deluge-full-max-ib HEAD
```

The probe uses the current combat rules and rotations for both builds. It prints one JSON record per comparison and exits with a nonzero status if a constraint fails.

| Build                        | Build ID                            | Global target                                 | CN target                                     |
| ---------------------------- | ----------------------------------- | --------------------------------------------- | --------------------------------------------- |
| Fully Relayed Max Affinity   | `deluge-fully-relayed-max-affinity` | Dummy 1 Min Smolder (`dummy-1-min-smolder`)   | Dummy 1 Min Smolder (`dummy-1-min-smolder`)   |
| Full Max Ivorybloom          | `deluge-full-max-ib`                | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) |
| Fully Relayed Max Ivorybloom | `deluge-fully-relayed-max-ib`       | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) |
| Fully Relayed Max Cloudshear | `deluge-fully-relayed-max-cs`       | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) |
| Fully Relayed Max Etherwrath | `deluge-fully-relayed-max-ew`       | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) |
| Fully Relayed Min Cloudshear | `deluge-fully-relayed-min-cs`       | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) |
| Fully Relayed Min Etherwrath | `deluge-fully-relayed-min-ew`       | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) | Dummy 1 Min WTS Team (`dummy-1-min-wts-team`) |

## Silkbind Wings

| Build                       | Build ID                            | Global target                                             | CN target                                                 |
| --------------------------- | ----------------------------------- | --------------------------------------------------------- | --------------------------------------------------------- |
| Fully Relayed Double Min    | `wings-fully-relayed-double-min`    | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) |
| Fully Relayed Min Attribute | `wings-fully-relayed-min-attribute` | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) |
| Fully Relayed Min           | `wings-fully-relayed-min`           | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) |
| Full Min                    | `wings-graduate`                    | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) |
| Fully Relayed Max           | `wings-max`                         | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) | Dummy 1 Min Jadebreaker (`wings-dummy-1-min-jadebreaker`) |

## Bamboocut Wind

| Build             | Build ID                 | Global target                                      | CN target                                          |
| ----------------- | ------------------------ | -------------------------------------------------- | -------------------------------------------------- |
| Full Min          | `wind-full-min`          | Dummy 1 Min No Dodge (`wind-dummy-1-min-no-dodge`) | Dummy 1 Min No Dodge (`wind-dummy-1-min-no-dodge`) |
| Fully Relayed Max | `wind-fully-relayed-max` | Dummy 1 Min No Dodge (`wind-dummy-1-min-no-dodge`) | Dummy 1 Min No Dodge (`wind-dummy-1-min-no-dodge`) |
| Fully Relayed Min | `wind-fully-relayed-min` | Dummy 1 Min No Dodge (`wind-dummy-1-min-no-dodge`) | Dummy 1 Min No Dodge (`wind-dummy-1-min-no-dodge`) |

## Bamboocut Dust

| Build                   | Build ID                    | Global target                             | CN target                                 |
| ----------------------- | --------------------------- | ----------------------------------------- | ----------------------------------------- |
| Full Min                | `dust-full-min`             | Dummy 1 Min (`dust-dummy-1-min`)          | Dummy 1 Min (`dust-dummy-1-min`)          |
| Fully Relayed Max       | `dust-fully-relayed-max`    | Dummy 1 Min (`dust-dummy-1-min`)          | Dummy 1 Min (`dust-dummy-1-min`)          |
| Fully Relayed Min       | `dust-fully-relayed-min`    | Dummy 1 Min (`dust-dummy-1-min`)          | Dummy 1 Min (`dust-dummy-1-min`)          |
| Fully Relayed Min Dodge | `dust-fully-relayed-min-bp` | Dummy 1 Min Dodge (`dust-dummy-1-min-bp`) | Dummy 1 Min Dodge (`dust-dummy-1-min-bp`) |

## Bamboocut Kite

| Build                   | Build ID                    | Global target                             | CN target                                 |
| ----------------------- | --------------------------- | ----------------------------------------- | ----------------------------------------- |
| Fully Relayed Max       | `kite-fully-relayed-max`    | Dummy 1 Min (`kite-dummy-1-min`)          | Dummy 1 Min (`kite-dummy-1-min`)          |
| Fully Relayed Min       | `kite-fully-relayed-min`    | Dummy 1 Min (`kite-dummy-1-min`)          | Dummy 1 Min (`kite-dummy-1-min`)          |
| Full Min Dodge          | `kite-full-min-bp`          | Dummy 1 Min Dodge (`kite-dummy-1-min-bp`) | Dummy 1 Min Dodge (`kite-dummy-1-min-bp`) |
| Fully Relayed Min Dodge | `kite-fully-relayed-min-bp` | Dummy 1 Min Dodge (`kite-dummy-1-min-bp`) | Dummy 1 Min Dodge (`kite-dummy-1-min-bp`) |
| Fully Relayed Max Dodge | `kite-fully-relayed-max-bp` | Dummy 1 Min Dodge (`kite-dummy-1-min-bp`) | Dummy 1 Min Dodge (`kite-dummy-1-min-bp`) |

## Bamboocut Draught

| Build                   | Build ID                       | Global target                                | CN target                                    |
| ----------------------- | ------------------------------ | -------------------------------------------- | -------------------------------------------- |
| Full Max                | `draught-full-max`             | Dummy 1 Min (`draught-dummy-1-min`)          | Dummy 1 Min (`draught-dummy-1-min`)          |
| Full Min                | `draught-full-min`             | Dummy 1 Min (`draught-dummy-1-min`)          | Dummy 1 Min (`draught-dummy-1-min`)          |
| Fully Relayed Max       | `draught-fully-relayed-max`    | Dummy 1 Min (`draught-dummy-1-min`)          | Dummy 1 Min (`draught-dummy-1-min`)          |
| Fully Relayed Min       | `draught-fully-relayed-min`    | Dummy 1 Min (`draught-dummy-1-min`)          | Dummy 1 Min (`draught-dummy-1-min`)          |
| Full Max Dodge          | `draught-full-max-bp`          | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) |
| Full Min Dodge          | `draught-full-min-bp`          | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) |
| Fully Relayed Max Dodge | `draught-fully-relayed-max-bp` | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) |
| Fully Relayed Min Dodge | `draught-fully-relayed-min-bp` | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) | Dummy 1 Min Dodge (`draught-dummy-1-min-bp`) |
