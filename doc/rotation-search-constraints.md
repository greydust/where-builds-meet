# Dummy rotation search constraints

## Global

Use these settings to draft and compare rotations. A row overrides the shared settings only where specified.

- Use the Global server and BT19 by default.
- Always enable Distance Evaluation (`distanceEvaluation: true`) when drafting, improving, calibrating, or comparing rotations. Keep it enabled in every saved preset.
- Use the path's default build and 40 ms ping. Use Water-Fire Divinecraft for all Deluge rotations and Fire-Poison for other paths.
- Deluge rotations may use the Add Dew event to start combat with 100 Dew. Keep Dew finite during combat.
- For Deluge, only heal before combat to apply an opening buff or to unlock Endless Cloud with Cloudburst Healing. Never use pre-fight healing to generate Dew, recover Vitality, or stack Yi River. Incidental stacks from an allowed cast are fine.
- Use Voidrot for Bellstrike (Splendor, Umbra, Bolt), Purewrath for Deluge and Wraithstrike for all other paths.
- Do not spend Vitality before battle and recover it to build Purewrath stacks. Keep setup short and optimize damage through in-combat actions.
- Use one branch per skill for the entire rotation, including setup. For example, choose regular Dragon's Breath or Smolder and keep that choice for every cast.
- Target a Sword Trial dummy with automatic Qi damage. Set target auto attacks to the explicit On or Off value for each rotation. An unspecified setting means Off. When On, use Dodge and let incoming attacks trigger Perfect Dodge. Ascent may also use 兼山定勢 for a staff parry. Never insert 逐星退月 directly. Never insert Perfect Dodge directly. When Off, exclude Perfect Dodge, successful Deflect and any other effect that requires an incoming attack. Ordinary Deflect cancels are allowed. Ascent non-tank may parry its own automatic Drifting Lanterns arrows with 兼山定勢.
- Prefer ordinary Deflect followed by Delay to fill any remaining time. Use Defense only when required, such as when Deflect would take too long or the rotation needs a successful block. Defense and Deflect both charge input ping. Subtract the current weapon’s Deflect duration from the Defense hold and omit a zero-length Delay.
- Never use Defense to cancel into a charged attack. Holding Defense can block the charge input. Use ordinary Deflect where legal or let the previous skill recover. Ignore Qi events when identifying the next input.
- Exclude encounter mechanisms such as Summon Lightning from all dummy rotations, including pre-fight setup.
- Verify intended hits against simulated movement. For all three Strength Pure rotations, approach after the opener and confirm the first Snowbreak Spring connects before counting its damage or soldiers.
- Minimize pre-fight time. Schedule setup skills as late as their cooldowns, buff windows and follow-ups allow. Fit Legion Summon into existing waits where possible. If Drunken Poet must be used twice, let the first Intoxicated buff expire before the second drink. Recheck both Dragon's Breath timings, automatic Qi crossings and the final hit after shortening setup.
- Aim for the last intended hit around 59.5 seconds. Keep Battle End at 60 seconds and score the entire fight. Grounded Jade's 30-second variant uses a 30-second fight.
- IV means infinite Vitality. For finite rotations, check that each cast can pay its cost when it occurs, even if the final balance is positive.
- Deluge uses Seasonal Edge T6. A fixed rotation may spend chance-based Yield Vitality if a possible sequence of Yield rolls funds every cast at the time of use. Check the simulated maximum available Vitality before each spend, respecting the cap and proc timing. Score all rolls with their normal probabilities and the simulator's proportional Mystic damage penalty for each ending deficit. Never force Yield for scoring.
- Replace XX with the simulated count. BB means Blood Burst, DH means Dragon Head, WTS means World to Sword and PC means Phantom Chime.

| Path     | Rotation name            | Vitality | Auto attacks | Build or rotation requirements                                                                                                                |
| -------- | ------------------------ | -------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Ascent   | Dummy 1 Min              | Finite   | On           | Fully Relayed Max Build. Time 兼山定勢 against actual attacks for 彈反.                                                                       |
| Ascent   | Dummy 1 Min non-tank     | Finite   | Off          | Fully Relayed Max Build. Use only automatic Drifting Lanterns self-hits for 彈反.                                                             |
| Splendor | Dummy 1 Min XX Waves     | Finite   | Off          | Include the wave count.                                                                                                                       |
| Umbra    | XX BB DH                 | Infinite | Off          | Use Dragon Head.                                                                                                                              |
| Umbra    | XX BB                    | Infinite | Off          | Exclude Dragon Head.                                                                                                                          |
| Bolt     | Dummy 1 Min              | Finite   | Off          | Default build                                                                                                                                 |
| Might    | Dummy 1 Min IV           | Infinite | On           | Use Dodge and let dummy attacks trigger Perfect Dodge.                                                                                        |
| Might    | Dummy 1 Min              | Finite   | On           | No Perfect Dodge.                                                                                                                             |
| Strength | Mixed Dummy 1 Min IV     | Infinite | Off          | Mixed Fully Relayed Min                                                                                                                       |
| Strength | Mixed Dummy 1 Min        | Finite   | Off          | Mixed Fully Relayed Min                                                                                                                       |
| Strength | Pure Dummy 1 Min BP IV   | Infinite | On           | Pure Fully Relayed Min                                                                                                                        |
| Strength | Pure Dummy 1 Min BP      | Finite   | On           | Pure Fully Relayed Min                                                                                                                        |
| Strength | Pure Dummy 1 Min         | Finite   | Off          | Pure Fully Relayed Min EW Build                                                                                                               |
| Jade     | Grounded Dummy 1 Min     | Finite   | On           | Fully Relayed Max BP. For each Blossom top-up, use the 35-Blossom Colorful Phoenix cancel or another Umbrella Q if it is off cooldown.        |
| Jade     | Grounded Dummy 30 Sec IV | Infinite | On           | Fully Relayed Max BP Mystic. Set Battle End to 30 seconds.                                                                                    |
| Jade     | Hybrid Dummy 1 Min       | Finite   | On           | Fully Relayed Max TB. Follow Umbrella Q with Light Charged for every Blossom top-up, including after the opener. Do not use Colorful Phoenix. |
| Jade     | Flying Dummy 1 Min       | Finite   | On           | Fully Relayed Max TB. Maximize uninterrupted Light Charged time on each cast. See Jade Flying below.                                          |
| Deluge   | Dummy 1 Min Regular Fire | Finite   | On           | Use regular Dragon's Breath. Exclude World to Sword.                                                                                          |
| Deluge   | Dummy 1 Min Smolder      | Finite   | On           | Use Dragon's Breath Smolder. Exclude World to Sword.                                                                                          |
| Deluge   | Dummy 1 Min WTS Team     | Finite   | On           | Use World to Sword with group type Team.                                                                                                      |
| Deluge   | Dummy 1 Min WTS          | Finite   | On           | Use World to Sword with group type Solo.                                                                                                      |
| Wings    | Dummy 1 Min Jadebreaker  | Finite   | Off          | Cast Ripple Jadebreaker on cooldown for buff coverage, including immediately after the reset. Spend 100 Noble Will on each of four casts.     |
| Wings    | Dummy 1 Min Dawnsun      | Finite   | Off          | Cast Ripple Dawnsun on cooldown for buff coverage, including immediately after the reset. Spend 100 Noble Will on each of four casts.         |
| Wind     | Dummy 1 Min IV           | Infinite | On           | No Medicine. Use ordinary Dodge against dummy attacks. Greed Bane - Soul may also trigger Perfect Dodge.                                      |
| Wind     | Dummy 1 Min IV No Dodge  | Infinite | Off          | No Medicine or Dodge inputs. Greed Bane - Soul may trigger Perfect Dodge without an incoming attack.                                          |
| Wind     | Dummy 1 Min No Dodge     | Finite   | Off          | No Medicine or Dodge inputs. Greed Bane - Soul may trigger Perfect Dodge without an incoming attack.                                          |
| Dust     | Dummy 1 Min              | Finite   | Off          | Default build                                                                                                                                 |
| Dust     | Dummy 1 Min BP           | Finite   | On           | Fully Relayed Min BP. Cyclone Waltz may dodge automatic Drifting Lanterns splash.                                                             |
| Dust     | Dummy 1 Min BP IV        | Infinite | On           | Fully Relayed Min BP. Cyclone Waltz may dodge automatic Drifting Lanterns splash.                                                             |
| Dust     | Dummy 1 Min 100% PC      | Finite   | Off          | Aim for nearly 100% Phantom Chime coverage.                                                                                                   |
| Kite     | Dummy 1 Min BP           | Finite   | On           | Fully Relayed Min BP.                                                                                                                         |
| Kite     | Dummy 1 Min IV BP DH     | Infinite | On           | Fully Relayed Max BP. Use Dragon Head.                                                                                                        |
| Kite     | Dummy 1 Min              | Finite   | Off          | Fully Relayed Min.                                                                                                                            |
| Draught  | Dummy 1 Min              | Finite   | Off          | Fully Relayed Min                                                                                                                             |
| Draught  | Dummy 1 Min BP           | Finite   | On           | Fully Relayed Min BP                                                                                                                          |

Both Might variants require Defense for the paired incoming hits that build Cadence. See [Might encounter alignment](skill-data.md#might-encounter-alignment) for the minimum hold exceptions. For Bursting Nine, use seven hits per volley at 1 m and fewer farther away. Verify the count at the actual distance.

Keep automatic Qi enabled for search exports. Before saving a preset under `data/rotation/`, follow the fixed Qi calibration procedure in [AGENTS.md](../AGENTS.md).

### Jade Flying

Aim for the full 10 seconds of Light Charged (Spring Away) every time. Let Endurance recover between casts. Prioritize sustained flight over cast count and DPS.

The one-minute benchmark fits three full channels for 30 seconds of flight. Keep all three when optimizing damage. Check actual channel time in the simulator, excluding startup and recovery. A 10-second setting can end early if Endurance runs out. At BT19 and 40 ms, each complete channel fires 60 projectiles.

## CN

Use the CN server and BT26 by default. Follow the [Global](#global) rotation table with the build exceptions below.
All other Global constraints apply unchanged, including the [Jade Flying](#jade-flying) requirements.

### Strength

For Strength **Pure Dummy 1 Min** (`pure-dummy-1-min-ew`), use **Pure Fully Relayed Min** (`pure-fully-relayed-min`), the same CN build used by both Pure Dodge rotations. Keep Vitality finite and dummy auto attacks off. The separate EW build is Global-only. CN calls the two Pure BP presets **Pure Dummy 1 Min Dodge** and **Pure Dummy 1 Min Dodge IV**. Both use dummy auto attacks.
