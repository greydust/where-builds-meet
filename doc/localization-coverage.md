# Localization catalog coverage

The 14 Dodge build labels for Jade, Dust, Kite and Draught reuse `data.skill.general.Dodge.name` across all eleven published non-English locales. AI language review covered the Dodge wording in each locale. The labels have no human review. The rename leaves coverage counts unchanged.

The catalog contains 2,631 messages. The five Draught, Dust and Kite Dodge rotation names reuse the catalog Dodge term. All seven Dodge rotation labels received independent AI review in the eleven published non-English locales, without human review. Both servers share the two Strength Dodge labels, which combine existing Pure rotation names with the catalog Dodge term. All eleven published non-English versions received independent AI review without human review. The Max Etherwrath build uses the existing Max build wording and Etherwrath set name in all eleven published non-English locales with independent AI review. The Min Cloudshear build combines the existing Min Etherwrath wording and Cloudshear set name in all eleven published non-English locales with independent AI review. CN Splendor reuses the previous 90-wave wording with 87 waves in all eleven published non-English locales. The Russian plural received independent AI review. The set picker uses 28 Global four-piece descriptions in all published locales from the December 31 Global export (696d6317), matching normal item sets to passive skill description references, with diff records taking precedence. The 13 CN descriptions use the December 31 CN export (c2207ac0) with provisional translations for the other published locales. Some CN-only skill names retain their Chinese names. Korean uses 보스 for the game’s BOSS label. The previews received independent AI review across the published non-English locales, without human review. Wording corrections follow the Chinese triggers where localized exports differ, including Moonflare (hit while defending) and Swallowcall (low Qi or a Qi Anomaly).

All eleven non-English locales use the December 25 Global item names from `stuff_items.json` and base translation references 238002940524797910, 5366673675913524141, 7426087576576373579 and 10853504167577341784. These are direct game exports without independent or human review. The CN-only Solo 26–27 dish uses its Chinese source name and provisional AI translations without independent review.

The Ascent non-tank preset reuses the existing one-minute dummy labels. The qualifiers received AI translation and independent AI review across eleven published non-English locales, without human review.

The Add Dew event and its signed amount field reuse the existing Dew glossary and resource event wording. Both labels received AI translation and independent AI review in all eleven non-English locales.

Guo Xin and Moongazing Maiden use Global
snapshot `78177b4d`, base references `10972797341551249197` and
`10809444708563565319`, respectively. All eleven published translations
received independent AI review. The Maiden uses the encounter actor's recount
name, including the Vietnamese spelling Viện.

The rotation editor's skill branch warning
has AI translations in all eleven published non-English locales. The translations
passed structural checks and have not had independent language review.

All 36 gear affix labels use the Global
Lite export `2026-12-11-a88da978` in English and all eleven published translations.
Each `stat.*` label uses the matching `equip_affix_config.affix_des` reference
from the highest supported tier, preferring the higher matching ID and the
locale diff over base. Use property 371 for boss damage and 372 for player
damage. The client uses different wording across weapon families.

Backward Dodge combines the existing Dodge term with a simulator direction.
All eleven published non-English translations received independent AI review.

The rotation editor's Move to and Stand Still options have AI translations
and independent AI review in all eleven published non-English locales.

The original ten site-authored sign-in messages have AI translations and independent
AI review in all eleven published non-English locales. Review clarified that
sign-out ends local access, kept the editor's translated name and checked the
draft warning. The private module's eleven messages moved to its internal
catalog. The browser retention label and updated sign-out explanation are
AI translations pending independent review. None have received human language review.

The UID confirmation, instructions, and neutral verification failure message
have AI translations and independent AI review in all eleven published
non-English locales.

Mixed Dummy 1 Min restores the historical finite rotation label from the
catalog preceding `3718c682` in all eleven published non-English locales.

UID import removes the EU-only error from all published locales. Lookup
failures outside the known API responses use the existing localized
unavailable message.

The editor's combo eligibility warning adds one message with independent AI
language review in all eleven published non-English locales.

The 25 ms Umbra Dragon Head preset reuses the existing localized rotation name,
latency unit, and Swallow’s Agility name in all published locales.

Sword Charged and Spear Q add two site-authored short names for Umbra skills.
The published locales reuse the existing weapon names and rotation notation.

The rotation picker restores historical variant labels for shortcuts with distinct
casts or outcomes, reusing their localized names and short names.
Crisscross - Second Track Slash uses its existing localized name in the picker.
Daunting Strike and Shadow Step retain their localized base names and restore
their historical localized cancel shortcuts.

The rotation modifiers add seven labels with independent AI review in all
eleven published non-English locales. Timing variants inherit their skill's
localized name and short name. The Drink timing reuses the existing localized
component label. Force Miss adds one label with independent AI review in all
eleven published non-English locales. Legion Summon's timing label uses the
existing summon terminology and received independent AI review.

The Original appearance option adds one independently AI-reviewed label in each
of the eleven published non-English locales.

The Global PvP import catalog uses 72 description records for 208 stable
attunement keys and 322 mapped affix IDs. The November 26 export supplies
the path effects. Global Lite manifest a88da978 (December 11) confirms
36 universal effects in type 2 pools 2208–2212 with path ID zero. Description lookup
uses decoded text on the same localization reference. The site's English
description serves as fallback when a locale lacks matching text.

Five Bolt Inner Way names now have site-authored translations in nine locales.
The same wording appears in six effect descriptions and two Moonlit Expanse
damage-group labels. This changes 117 populated cells and leaves the message
count at 2,220.

The gear search modal adds six messages with independent AI language review
across all eleven published non-English locales. Its three option explanations
use the same game terminology across those locales. The Chinese labels use the
requested short names. The inline progress message reuses existing translations
in all published locales.

The Privacy Policy and Terms of Service footer links add two messages per
published locale. All eleven non-English locales received independent AI
language review of the labels. The linked policy pages are in English.

Existing translations carry over to the aligned preset names. New infinite
Vitality modifiers reuse the localized setting label. The two Strength EW
build labels use the localized Envigorated Warrior name in all eleven
published non-English locales.

The Character workspace has fifteen messages with independent AI review across all eleven published non-English locales. The legacy save prompt adds three messages and reuses the existing export labels.

The Google Drive account flow covers 19 UI messages with independently AI-reviewed text in all eleven published non-English locales. The Settings switch reuses the existing Dev mode translations. Browser and human language review were not performed.

The November 26 export supplies Global English Bolt names for martial arts,
skills, Inner Ways, effects, attunements, and gear sets. An independent AI
reviewer verified the English mappings against the exported source records.
The localization database did not supply the checked updated Global references
in the other languages. The catalog retains their existing Bolt names and the
Chinese Shadecrest name. All published locales have 2,180 populated messages.
The two Sacred Sunderpoint buff descriptions use the new NPC values in every
locale. This pass used source and generated-catalog checks.

Traditional Chinese and Korean retain complete coverage outside the PvP import labels.
Catalog cells include datamined terms, separately authored translations, and retained
technical notation or proper names. The importer fills only unambiguous empty cells;
it preserves existing translations. Coverage measures populated catalog cells, not
linguistic accuracy or availability of official localized names. Missing messages fall
back to English. See [translation review](localization-review.md) for review scope and limits.

All eleven published non-English locales contain all 2118 messages after the
Global 2.4 promotion. Seven new messages per locale combine source-recovered
terms, reused catalog terminology, and AI-prepared simulator labels/descriptions.
Three existing descriptions per locale were corrected for changed mechanics.
This is complete cell coverage, not human language approval; see the review log.

The level-100 script addition fills 143 new cells (13 messages in eleven locales).
Names are recovered from shared datamine references; the three distinct passive
descriptions are AI-translated and independently AI-reviewed per locale.
No browser or human language review was performed.

The Dust Cyclone addition fills 154 cells (14 messages in eleven locales),
bringing every published locale to 2,132 messages. Its base skill name is
recovered from the 17 November snapshot; simulator modifiers and the charge
description received independent AI review per language. No browser or human
language review was performed.

The Dust Cyclone addition fills 154 cells (14 messages in eleven locales),
bringing every published locale to 2,132 messages. Its base skill name is
recovered from the 17 November snapshot; simulator modifiers and the charge
description received independent AI review per language. No browser or human
language review was performed.

The two supplied Mhysa rotation titles are retained verbatim as creator-authored
names in all eleven non-English locales. This adds 22 populated cells. No
translation or language review was needed for these preserved titles; browser
review was not performed.

The global buff option descriptions add 16 messages per locale (176 non-English
cells), bringing every published locale to 2,173 populated messages. These are
AI-authored simulator descriptions using existing catalog terminology, with
independent AI review per language. No new official datamine matches are claimed.
Browser and human language review were not performed.

The suggestion gain-range addition supplies two new messages in all eleven
published non-English locales (22 cells) and removes the obsolete smaller-retune
hint. The catalog now contains 2,174 populated messages per published locale.
The new UI wording received independent AI review per language; accepted
clarifications concern numerical ranges and whole-plan gains, not sums of
percentages. No new official game terminology, human review, or browser inspection
is claimed.

The two Umbra Max Mystic preset labels add 22 translated cells using existing
Mystic Skill and gear relay terminology. Traditional Chinese, Korean, and
Japanese received independent AI review. All eleven published non-English
locales cover 2,182 messages. No browser or human language review was performed.

Rotation interrupt timing adds three simulator messages in all eleven
published non-English locales. Each language received independent AI review
of the timing options and the invalid-rotation message.

Realmplay's name comes from the November 26 Global localization snapshot,
base reference `2067484244785855126`, in all eleven published non-English
locales. German, Latin American Spanish, Brazilian Portuguese, and Russian
use Realmplay in the source.

The December 11 Global Lite snapshot `a88da978` supplies the three Script
names from references `7346626755795800396`, `10735983503755289679`,
and `13386166468602359070`. Their tooltip text comes from references
`15899949850785250720`, `14990539184317922950`, and `14403802709115299371`.
All eleven published non-English locales have the source text, with game
color markers removed. The Use Medicine event label is authored for the
rotation editor.
