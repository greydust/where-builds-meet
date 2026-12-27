# MOVEPOST interrupt audit

Reviewed 371 definitions under `data/skill` against Global 27bf9ab8
`wwm-skill-actions.zip`. For each `interruptPriority.sourceSkillId`, join
the layer-zero skills row via `attackline` to its action. Match timeline
graph keyframes to SkillState nodes and compare unscaled times to
`defaultInterruptTime` or `castTime`. Check the executing branch and
startup separately. A shared ID alone does not identify a combo stage.

The controller selects the lower-priority mask on a tie. Code 3 matches
MOVEPOST and POST. All 403 combo masks and 397 explicit non-combo masks
include it. The other six rows omit the non-combo mask. No default was
inferred for them. Special commands, guard windows and weapon requirements
still apply. These are client eligibility times. Server acceptance and
frame rounding were not measured.

## Earlier choices

| Calculator skill                 |       Cast-relative seconds | Evidence                                                                              |
| -------------------------------- | --------------------------: | ------------------------------------------------------------------------------------- |
| DriftingLanterns                 |                    1.234783 | Combat timeline 979, distinct from priority clear at 1.217391                         |
| DriftingLanternsDetonate         |                        1.45 | 0.05 startup plus timeline 498 at 1.4                                                 |
| Flamelash                        |                    0.681818 | Timeline 26, including the active priority override                                   |
| Avalanche                        |                       2.314 | Timeline 165, same clock as its guard opening                                         |
| SnaringLash                      |                        0.97 | Timeline 269, same branch as its guard opening                                        |
| VerdantGust                      |                    0.666667 | Timeline 62                                                                           |
| BoundlessBloom                   |                        0.75 | Supplemental Global 20303102, timeline 158. The unbound second attack remains at 1 s. |
| EndlessCloud                     |                        0.88 | qx_kswr_new timeline 37                                                               |
| HiddenSwordLight                 |                    0.513077 | Timeline 59, first light                                                              |
| HiddenSwordHeavy                 |                    0.808333 | 0.2 tap selection plus timeline 100                                                   |
| HiddenSwordAirborneLight         |                       0.993 | Estimated landing at 0.923 plus timeline 19 at 0.07                                   |
| HiddenSwordJumpStrike            |                       1.103 | Same landing plus timeline 26 at 0.18                                                 |
| JumpHeavy                        |                       1.103 | Same landing plus timeline 39 at 0.18                                                 |
| NightwickTipsylay                |                        0.85 | Opening animation 117, excluding the loop exit                                        |
| HiddenSwordLight2 / 3 / 4        | 0.641667 / 0.595833 / 0.607 | Global Lite a88da978 Grey timelines 83, 93, 35                                        |
| HiddenSwordHeavy2 / 3            |                  1.05 / 1.2 | Grey timelines 29 and 25                                                              |
| EmeraldDewtouch2                 |                    0.666667 | Stage 20301056 timelines 58 and 59                                                    |
| VirtuousEnthroned2ndHit / 3rdHit |         0.358462 / 0.791667 | Actions 20901007 and 20901008 timelines 89 and 99                                     |

## Remaining coverage

The following groups are mutually exclusive after the 22 choices above.

- 59 definitions already match a MOVEPOST time within 0.51 ms, allowing for
  rounded data. Another 11 recover before the earliest extracted marker.
  MorningDrizzle and UnfadingFlowerRelease have no extracted MOVEPOST.
- 25 have component, conditional or zero-duration clocks. Preserve local
  recovery and explicit interrupts. For example HeavenwillDeclared selects
  0.625 or 1.090909 by distance. Drunken Poet uses separate strike clocks.
- 33 have a numerically earlier candidate on another or unresolved clock.
  See the review below.
- 35 have a source ID without a corresponding action in this Global bundle,
  including CN Ascent, defensive commands and later combo stages. Supplemental
  geometry confirms CrisscrossSecondTrackSlash2 already ends at 1.439167.
- 184 have no direct priority source ID. These include triggered effects,
  internal components and regional skills. No universal time was assigned.

### Earlier candidates left unchanged

- BoltBlueCharged, BoltBlueQ, ScarletSpin, CycloneWaltz, ForsakenFame,
  PeaksSpringlessSilence, BladeboundThread, RippleJadebreaker, RippleDawnsun,
  SoaringSpin2, LeapingToadFull, DauntingStrike, PhalanxbaneLight1,
  SnowpartingLightCharged and EndOfGale use holds, startup, loops or multiple
  phases. For example DauntingStrike adds 0.5 to 0.411765 and EndOfGale
  adds 0.7 to 1.120909. Applying the local marker directly cuts startup.
- VirtuousEnthroned1stHit, RighteousReign5thHit and 6thHit, InfernalFlamelashLight2
  through 5, EmeraldDewtouch3, Dragonquench2 through 4 need the selected
  stage. Supplemental Lite stage rows confirm the existing rounded gates for
  Righteous Reign, Infernal, Dewtouch and Dragonquench. The Virtuous opener
  has a separate hold branch and an unresolved startup offset.
- RodentsResilienceCharge and PiercingDartCharge are modeled holds.
  PiercingDart uses the charging stance ID for its priority. Its release
  hits come from other actions. The 0.55 stance marker cannot time the release.
- CloudburstHealing has secondary timelines at 0.8 and 0.877 without a
  confirmed mapping to the modeled cast. EchoesOfAThousandPlants uses POST
  on timeline 105. PredatorsShield includes a zero-time alternate state.
  SnowpartingSpecial keeps the reviewed 2.066 opening pending reconciliation
  with the 2.061 local marker in this export.

This audit covers the shared calculator definitions. A separate native CN
action graph and mask comparison remains unverified.
