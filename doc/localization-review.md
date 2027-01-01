# Localization translation review

Global Deluge’s Fully Relayed Max and Min Cloudshear builds reuse the corresponding build label patterns and Cloudshear set name in all 11 published non-English locales. AI reviewers checked the set names. Some compact labels leave the physical attack stat implicit, consistent with the other Max builds. No human or browser review was performed.

Dust reuses Kite’s Fully Relayed Min BP Build label in all 11 published
non-English locales. Dummy 1 Min BP IV uses Kite’s IV BP DH label through
Breaking Point, omitting the Dragon Head suffix. These 22 cells reuse
catalog terminology. No new human or browser review was performed.

The finite Dust BP draft reuses Kite’s Dummy 1 Min BP label across all 11 published non-English locales.

The Silkbind - Deluge subtitle adds 11 localized labels using the Silkbind - Wings
format and existing Deluge names. Independent AI review checked each combination
against both catalog entries. The buttons reuse the full and short Floating Grace
names and the Cloudshear set name. No human or browser review was performed.

The Deluge + Cloudshear tooltip replaces the Mixed tooltip in all 11 published
non-English locales. The 11 AI translations reuse catalog names and received
independent AI review for timing, bonus values, and the Wings override.
No human or browser review was performed.

Ascent (CN fd03a960) adds 66 labels. Ascent is the supplied English path name. Chinese uses 霄. The other names use Traditional Chinese defaults, with Simplified Chinese from source names and script conversion for simulator labels. Published locales without known names retain the Traditional labels, including 霄. These retained labels are not new translations. Independent AI review covered the initial Chinese names. Additional internal triggers and 赫日行空 were self-reviewed. No human approval is implied.

The Waveborn and Clearfall update adds 88 translated catalog cells across the
11 published non-English locales. The Global export supplies the English names
and mechanics. Each locale received a separate AI review of its four messages,
which are shared by the selector and buff tooltips. Localized item names are
provisional. No human or browser review was performed for these messages.

On November 11, 2026, 14,531 previously empty cells were filled across nine
languages using the repository `wwm-localization` skill. Each language received
a separate-author AI review of its entire new batch. The integrating agent also
checked substantive corrections against component/data context and the source.
This is AI review, not native-speaker human approval. Previously populated cells,
English sources, semantic IDs, formulas, and stored user data were preserved.

| Language                       | New messages reviewed | Corrected during review | Entries retaining Chinese names |
| ------------------------------ | --------------------: | ----------------------: | ------------------------------: |
| Simplified Chinese (`zh-Hans`) |                  1432 |                      21 |                               0 |
| Japanese (`ja`)                |                  1481 |                       2 |                              96 |
| Korean (`ko`)                  |                     0 |                       0 |                              96 |
| Latin American Spanish (`es`)  |                  1692 |                     213 |                              96 |
| French (`fr`)                  |                  1763 |                     114 |                              96 |
| German (`de`)                  |                  1662 |                      64 |                              96 |
| Brazilian Portuguese (`pt`)    |                  1616 |                     303 |                              96 |
| Vietnamese (`vi`)              |                  1695 |                     113 |                              96 |
| Thai (`th`)                    |                  1625 |                      71 |                              96 |
| Russian (`ru`)                 |                  1565 |                     285 |                              96 |

The last column counts messages containing retained source-script names, including
descriptions and variants that reference them; it is not a count of unique names.
Korean had no missing messages in the original translation run. Its row records
the subsequent Bolt terminology verification, rather than a new translation or
full-language review: all 88 terminology entries match the Chinese policy in
both the catalog and generated Korean runtime asset, and all 96 retained-name
messages preserve their Chinese terms. No Korean translation changes were needed.
These are principally CN-only Bolt previews, such as 撥山取月槍, 決獄懸鋒槍,
神斷青鋒, and 歲星竊桃. Surrounding prose and general UI are translated;
retained spellings are not claimed to be official target-language names.

The user subsequently specified that Bolt terminology should intentionally
remain Chinese outside `zh-Hant` and `zh-Hans`. Japanese character adaptations
and Korean readings were aligned to the Chinese source names, including terms
embedded in descriptions. The user clarified that only the Bolt path name is
confirmed: complete skill names, short labels, effect/state labels, resource
names, and attunements remain Chinese, including their modifiers. The resource
`槍勢` is also preserved consistently. Before that alignment, German had one
extra retained-name entry because it alone among the seven non-CJK locales kept
`system.resource.spearMomentum` in Chinese. With the complete-label policy,
their current counts now agree at 96.

On November 23, 2026, the user supplied the English names Trialedge Spear,
Peakwane Spear, and Edge & Wane - Light/Heavy Attack Varied Combo DMG Boost.
The four weapon-specific English attunements use those spear names with the
existing Martial Art Skill DMG Boost and Special Skill DMG Boost wording.
The 25 Bolt skill short labels also use English in the English locale, with
Blue and Red identifying the two spears. The combo variants share their
respective Blue VC or Red VC short label.
The same 25 labels were localized in Japanese, Korean, Latin American Spanish,
French, German, Brazilian Portuguese, Vietnamese, Thai, and Russian. The
simulator labels received independent AI review.
Japanese also retains these 96 message entries. Its count uses the explicitly
retained Bolt message identities, including descriptions referencing the names,
rather than an unrestricted Han-character count that would include ordinary
Japanese kanji. An earlier report incorrectly excluded Japanese and showed zero;
the catalog already contained the retained Chinese terminology. The policy
changes, including authorized changes to previously
populated cells, are recorded separately in `locales/translation-review.json`.

## Terminology and semantic checks

Shared-reference recovery verifies effective English and target-language base/diff
records from snapshot `2026-11-09_05-54-00-540_+0000-FVu9ar`. Existing reviewed
catalog terms seed each language glossary. Unambiguous official base names are
reused when composing simulator stages, cancel routes, and effect descriptions.
Datamined base terms and authored simulator text have distinct provenance.

Review rejected misleading short-label matches: identical Chinese abbreviations
can refer to unrelated concepts. Examples included Soul Return versus Star Reacher,
light as illumination versus a light attack, and unrelated names matched by `Cad`.
Other corrections preserved charged-attack meaning, cancel modifiers, timing,
resource distinctions, stack caps, and negation. Dust preset `PC` means Phantom Chime;
Jade preset `TB` means Thunderous Bloom. The `QingyisCharm` semantic IDs display
Bitter Seasons, so new short labels use that concept rather than guessing from IDs.

`locales/glossary.json` records the new canonical `system.*` and `stat.*` terms.
`locales/translation-review.json` contains exact reviewed scope, correction keys,
findings, uncertainties, retained-name keys, and compact reference/layer evidence.
Neither file is loaded by the runtime.

### Preset terminology follow-up (November 11, 2026)

The user's acronym clarifications corrected 304 cells across 88 keys: localized
preset names now reuse Blood Burst (`爆血`), Dragon Head – Tide, Breaking Point,
Phantom Chime, and Infinite Vitality. The previous claim that Dust's `PC` meant
Perfect Catch was incorrect; its historical review findings are explicitly
superseded in the review JSON. English preset abbreviations remain unchanged.

All 67 explicit `[Cancel]` skill-variant messages use a consistent marker in each
locale. Both Chinese locales use exactly `[打斷]` per the user's preference.
Ordinary Cancel controls keep their interface wording. Separate-author AI
review covered each of the 11 target languages. Follow-up fixes removed four
Japanese `[戻る]` markers and clarified two Russian activation counts. This
follow-up did not receive native-speaker human approval or browser visual review.

## Limits and follow-up

This run fills missing cells; it does not re-audit every pre-existing translation.
Existing inconsistencies include `system.affinity` in Simplified Chinese, Japanese,
and Vietnamese using generic/social affinity wording while rate labels use combat
affinity. Some pre-existing Traditional Chinese descriptions also predate current
English mechanics. Existing unusual equipment names are preserved and identified
in the machine-readable review notes rather than silently replaced.

The Skill Editor still constructs a few sentences from separate labels and fragments.
New translations account for this context, but a future whole-message placeholder
would allow better inflection and punctuation in languages such as German and Russian.
This run does not change component structure or calculation behavior.

## Verification

All twelve language selections were exercised in the browser, including the
document language, native picker names, and translated character-stat heading.
Japanese, Vietnamese, Cyrillic, and Thai text rendered in the inspected views.
Thai was checked at a 390 × 844 viewport without page-wide horizontal overflow.
Long priority headers and setup comparison labels now wrap inside their columns;
the Vietnamese option check found no overflowing labels among 60 inspected spans.

The browser check also exposed a cached default-rotation name retaining a previous
language. Shared rotation results now retain the source name and localize it only
at display time. A regression test switches the display language without another
baseline calculation; Russian-to-Thai preset-label switching was also verified
in the browser. The preview reported no browser console errors.

Validation passed: localization extraction/check, formatting, lint, TypeScript,
production build, and all 2,083 tests across 324 test files. Lint retains existing
array-index-key warnings, and the production build retains its existing large-chunk
warning. The first test attempt lost sandbox temporary cache files; rerunning
with the test temporary directory under ignored `local/` completed successfully.

Structural validation checks source identity, placeholder occurrence counts, empty
values, and glossary agreement. Numeric-format warnings require semantic inspection:
decimal commas, grouping spaces, and number words can differ without changing values.
The published-locale test enforces the complete English key set, and the runtime
fallback test explicitly removes a message from a locale asset.

## Restoring Blossom buff tooltips (November 11, 2026)

Added four messages per target language (44 cells across eleven languages):
Nurturing and Concentration names plus their received/dealt healing descriptions.
The 9 November export supplies the official names through buff 10235211,
reference `104426730756145859`, and buff 10235221, reference
`2154095943519966125`. The Concentration label appends the existing localized
Restoring Blossom name to distinguish it from Insightful Strike's buff.

Separate fresh-context AI reviewers checked all four messages in each language.
The Vietnamese outgoing-healing description adopts the reviewer's more natural
wording. The Japanese numeric-check warnings come from explicitly saying
"one stack"; every description retains the 2% bonus and duration refresh.
Official terminology and reviewed site copy are distinguished in
`locales/glossary.json`, with scope in `locales/translation-review.json`.
The catalog now has 2,069 fully populated messages in every published locale.
No human language review or browser visual review was performed for these additions.

## Dew resource and Mending Loom (November 11, 2026)

Five added messages per target locale bring the catalog to 2,074 messages:
the Dew column, Chill Beneath the Cloak's name/description, and two Mending Loom
proc labels that reuse the existing canonical term. The Dew and weapon-switch
buff text came from shared references `2327400898258542303`,
`18193664421151597536` and `7126743673987064969` in the 9 November export.
Separate fresh-context AI reviewers checked those three messages in all eleven
languages. Seven descriptions clarify outgoing healing and the 30-Dew total
generation limit; their glossary provenance is reviewed wording based on the
official text. Verified names remain unchanged. The two proc labels inherit
the existing Mending Loom translations. No browser inspection or human language
review was performed for this addition.

## Gear suggestions (November 12, 2026)

Thirteen site messages cover compact relay/retune suggestions, statuses and Turn
history in all eleven non-English locales. Separate fresh-context AI reviewers
checked each language, including the action headings and the no-improvement status used when neither
normal nor relayed retune outcomes improve the chosen baseline. Existing
Attunement, build and affix terminology is retained. Traditional and Simplified
Chinese Retuning terminology was checked against reference
`3201690222815843613` in the 9 November datamine; other new retune terms remain
reviewed site wording, not verified official translations. The catalog contains
2,087 fully populated messages per published locale. Structural batch checks
passed. A local-browser connection timed out, so no rendered layout or human
language review is claimed for these additions.

## DPS Breakdown terminology correction (November 12, 2026)

Reviewed the static Breakdown labels in every published locale and scanned the
English catalog for Chinese text outside Bolt terminology. Abrasion was wrongly
classified as a Chinese-only Bolt name. Restored the shared outcome and its Bolt
buff-description occurrence using combat heading reference
`4080480071151560224` in the 9 November datamine (decoded base records in all
published languages, heading markup removed). French also has a separate Usure
heading; the selected Abrasion heading supports the retained French wording.
Removed Abrasion from the retained-name review lists and corrected its glossary
provenance. Bolt-specific names, including the Bolt-tagged HanMang gear set,
remain Chinese.

An independent targeted AI terminology/context review also identified social
Affinity homonyms in Simplified Chinese, Japanese and Vietnamese. Those labels
now use the combat concept from the existing Affinity Rate terminology
(reference `10018761170712956558`). Japanese, French, German and Russian Triggers
labels now describe activation counts; Korean and Thai also make the count
explicit. Other static Breakdown labels required no concrete semantic correction.
Catalog coverage remains 2,087 messages per published locale. This was a targeted
terminology and context review, not full native-language approval of the catalog.
No browser visual review or human language review was performed.

## Export selection controls (November 13, 2026)

Added seven site UI messages in all eleven non-English published locales.
The 77 translations were AI-translated and AI-reviewed for export-dialog
context and existing catalog terminology. Review corrected rotation labels
in Chinese, Japanese and Korean, build labels in Portuguese, Vietnamese and
Thai, and preset/path wording in German and Vietnamese. No datamined game
names were introduced. Coverage is now 2,095 populated messages per published
locale. No browser visual review or human language review was performed.

## Unused inventory removal (November 13, 2026)

Added two site UI messages in all eleven non-English published locales (22 cells).
Separate AI reviewers checked each language against the bulk-removal behavior:
only items unused by every saved build are deleted, after confirmation, without
undo. Review aligned Traditional Chinese inventory and Portuguese build wording
with the catalog, clarified current non-use in Vietnamese, and made Russian count
wording independent of grammatical number. All concrete corrections were applied;
no unresolved findings remain. Coverage is 2,097 messages per published locale.
No datamined game names were introduced. No browser visual review or human
language review was performed.

## Global 2.4 promotion (November 14, 2026)

Filled 77 new cells (seven messages in eleven locales), reusing existing base
names and recovering Peerless Stance terminology from buff 200121's reference
416967418456822760 in snapshot `2026-11-13_22-03-37-422_+0000-ObxwZA`.
Empty Peak uses the matching Empty Mountain term at reference
13489077635949773146; its new diff reference is absent from the translation
SQLite, so this is a contextual terminology choice rather than a verified new
reference join. Other qualifiers and Empty Peak's description are AI-prepared.
An independent AI pass reviewed these 77 candidates; five terminology/scope
corrections were applied in Korean, Vietnamese, and Thai.

Corrected 33 existing cells for Frost, Bone Corrosion, and Dread: extraction
retained their old translations when English mechanics changed. A separate AI
prepared the replacements; the integrating agent reviewed numeric values,
source ownership, incoming damage, strict Qi thresholds, and damage channels.
No browser or native-speaker human review was performed.

## Level-100 scripts (November 17, 2026)

Added 143 cells across all eleven published non-English locales. Voidsky,
Soullink, and Purewrath names use decoded base-layer translations from
`2026-11-13_22-03-37-422_+0000-ObxwZA/wwm-translations.sqlite`, references
`16607455202105959519`, `15231055844499919564`, and `2212928221886346288`,
respectively. Each reference matches the Global consumable name; the language
mapping follows the localization workflow. These official names remain intact
where reviewers suggested stylistic alternatives.
The three distinct simulator passive descriptions are AI-translated; separate
AI reviewers checked each target locale. Corrections align Korean, Thai,
Japanese, Vietnamese, and German mechanics terminology with the catalog and
improve Spanish and Portuguese phrasing. Revised substantive terminology was
checked again. Structural batch checks preserve numeric values (decimal commas
and Japanese repetition counts account for numeric-token warnings).
Current coverage is 2,118 messages per published locale. No browser visual
inspection or human language review was performed.

## Dust Cyclone Waltz (November 17, 2026)

Added 14 messages in each of eleven non-English locales. The official umbrella
special name uses shared reference `10223783907721056490`, decoded base layer,
in `2026-11-17_02-51-23-199_+0000-GuZnCn/wwm-translations.sqlite`; per-language
provenance is recorded in the glossary. Phantom Chime terminology is reused
from the catalog. Separate AI reviewers checked every language's batch.
Accepted corrections clarify conversion labels, Japanese ongoing channeling,
and Korean charge consumption. The new Korean short labels use generic
umbrella special wording to avoid reusing Soulshade's unrelated skill name;
that correction received a follow-up review. Structural checks found no errors
or warnings. No rendered UI inspection or human language review was performed.

## Global buff option descriptions — 22 November 2026

All 16 new messages received independent AI review in each of the eleven
published non-English locales. Review clarified maximum-stack scope, the
ordinary-DoT weapon exception, Exhausted wording, uptime averaging, and existing
catalog terms. Numbers, conditions, and equipment exclusions were checked
against the English descriptions and combat data. The descriptions are authored
simulator copy using existing terminology; no new official strings were recovered.
No browser or human language review was performed.

The global descriptions now separate the full active/max-stack effect from an
explicit uptime/stack assumption and its averaged contribution. Both Floating
Grace variants use 40% uptime; Wings lists its separate Radiant Drum, Rustling,
and ally Cloudshear assumptions and its equipped-Drum behavior. The revised 15
descriptions per locale received independent AI language review. No browser or
human language review was performed.

Fearful Blade now states 75% uptime (15/20), averaging to -12 attribute resistance
and +6% Strength HP damage taken. Umbra retains full-uptime, five-stack Soul-Shaken
and gives one-stack Shattered Stone 10/12 uptime (83.33%), averaging to roughly
-4.17% Physical Defense. The two revised descriptions received independent AI
review in each published non-English locale; no browser or human review occurred.

### Suggestion gain ranges — 2026-11-23

Two new UI messages (`ui.buildTab.suggestionCombinedGain` and
`ui.buildTab.suggestionGainRangeHint`) were AI-translated and independently
AI-reviewed in zh-Hant, zh-Hans, ja, ko, es, fr, de, pt, vi, th, and ru. The
review checked numerical ranges, the scope of the numbered plan, recalculation
after alternatives, and `{gain}`/percentage notation. Minor clarity corrections
were accepted for Japanese, French, Vietnamese, Thai, and Russian. The wording
reuses catalog DPS and plan terminology; no official datamine recovery is claimed.
The obsolete smaller-retune hint was removed because overlapping ranges cannot
be described by one arbitrary order's marginal gain. Component rendering and
placeholder/coverage checks were performed; browser and human language review
were not performed.

### Rotation interrupt timing — 2026-11-24

`ui.app.fullCast`, `ui.app.interruptTiming`, and `ui.app.invalidInterrupt`
were AI-translated and independently AI-reviewed in all eleven published
non-English locales. The reviewers checked that the control lets a cast run
to completion and that the error covers both a missing and an ineligible
follow-up. These are simulator strings. No human language review was performed.

### Rotation modifiers and timing labels — 2026-12-05

Seven new simulator labels cover forced hit outcomes and the brief descriptions
of timing points. Each of the eleven published non-English locales received
independent AI review. Revisions clarify that the hit control chooses an
outcome and that recovery describes the end of the cast animation. Critical,
Affinity and Blossoms reuse the catalog's combat and resource terms.
No browser or human language review was performed.

The base-name cleanup reuses existing skill-name stems and short names.
Flute of the Tide uses its existing localized base wording. Drunken Poet
uses the Drink component's existing localized short name at 0 seconds.
The Force Miss option uses the existing combat terminology for missed hits,
with independent AI review in all eleven published non-English locales.

The one-second Summon marker uses the terminology already used for Legion
Summon and received independent AI review in all eleven published non-English
locales. UI verification used automated editor tests.
