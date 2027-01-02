# System Architecture

The Global 2.4 uses a generic `beforeDamage` setup trigger for outgoing
adjustments such as Empty Peak. It executes after hit eligibility but before
damage settlement and refreshes the action's effect snapshot. Existing damage
listeners still run after settlement. Talent stat formulas may declare a `when`
comparison between two input fields; the condition and amount both freeze against
the raw talent snapshot, so temporary combat stats cannot switch Might's branch.

Bolt's CN damage definitions opt into the shared `targetCorrectionBonus`
effect field for `TARGET_TAG_CORRECT + DAMAGE_UP`. It has its own multiplier,
separate from event-34 `baseDMGBonus`, Category 1 and Mechanism. Static
aggregates, full evaluation, prepared formulas and additive attribution all
use the same bracket; effects that omit it retain their existing arithmetic.
See [Bolt combat audit](bolt-combat-audit.md) for the source boundary.

## Purpose and deployment

Where Builds Meet is a client-only Where Winds Meet build and rotation simulator.
It is implemented with React, TypeScript, and Vite and is intended to run on
GitHub Pages without a backend. Game definitions are JSON files imported at
build time. User changes remain in browser storage. Deterministic calculation
work runs in a persistent Web Worker, while requested Monte Carlo simulations
run in their own disposable workers.

The Wings path uses `silkbindWings` as its path ID and `SilkbindWings` as its
eligibility tag. `src/application/persistence/legacy/wingsPath.ts` migrates the
former `silkbindWing` key in the selected path, active build and rotation maps,
and path-scoped inventory and build maps before current loaders validate them.
If both old and new keys exist in a map, the new key takes precedence.

## Rotation preset ordering

English build preset names put the path-specific type first when needed,
followed by Fully Relayed or Full, the stat focus, any variant suffix, and Build.
Rotation preset names put any path-specific type and credited author before the
target, then list the duration and modifiers. Use Min for one minute, Mins for
multiple minutes, and IV for infinite Vitality. Empty presets use placeholder
labels. Preset IDs are independent of display names. Dodge builds target Perfect Dodge opportunities and can use Breaking Point or Echoes of Oblivion. Their existing BP IDs remain stable for saved selections.

Rotation JSON files may define numeric `order` metadata. The catalog places
ordinary presets before test presets, then sorts by ascending order and file
path. An omitted order sorts after explicit orders. The picker puts custom
rotations before presets. Order metadata is removed from the playable rotation
record so changing list placement does not create migrated copies of stored
presets. Filenames continue to define preset IDs.

## Character workspaces

The browser startup gate offers exports before converting a legacy workspace
with saved builds, gear, or rotations. **Proceed** runs the migration after
the prompt. Workspaces without those records migrate as the app opens.

The character directory assigns at most one character to a combat path.
Selecting a linked path in the path picker activates its character. The
header can select a character independently. Editor navigation to a
different path keeps the character that owns the record being edited.

The existing build, rotation, and override stores load the active
character's storage. Changing the active character reloads those stores and
remounts the editors so their drafts and worker results cannot cross workspaces.
The Character sidebar keeps its own selection and reads saved builds,
custom rotations, and stat profiles without reloading those stores or
starting a calculation.
The Main tab's stat profiles and applied stat, attunement, and build setup
overrides also belong to the active character. Food, endurance food, Script,
and Divinecraft selections are likewise stored per character, device-locally:
changing the active character reloads them, and they are not part of cloud or
character backups or character profiles. Account sync uses the same
data boundaries and legacy migration as the browser.
See [Google Drive accounts and backups](google-drive-account.md).

## Spacing and sizing scale

`src/styles/tokens.css` defines the scale: `--space-3xs` through `--space-xl`, at
`0.125rem`, `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, and `2rem`. Every step
is a multiple of `0.25rem`, so a token and a bare multiple of that unit always
agree, and the two can be adopted independently. `AGENTS.md` requires new values to
come from this scale.

Desktop sizing is calibrated to a **2310 × 1323 CSS-pixel content viewport**
(2560 × 1440 monitor, 100% Windows scaling and browser zoom, maximized Firefox
with tabs on the left). Settings exposes **Display sizing** beside Layout.
`settingsStore` persists `default`, `screen`, or `window` under
`wwm-display-sizing-v1`; `App` exposes the choice as `data-display-sizing` on the
page shell. Missing or invalid settings use **Default**. The loader preserves
the earlier two-option selector's saved values: `browser` becomes `default`
and `fit` becomes `window`. Subsequent selections save the current values.
The selector is omitted in mobile mode, which retains the saved desktop
preference for the next desktop visit.

**Default** uses the browser's preferred font size at 100%. **Fit to screen**
scales that size by the monitor width divided by 2560. **Fit to window** scales
it by the browser's outer window width divided by 2560 and responds to window
resizes. The outer width uses desktop coordinates, so page zoom can still enlarge
the content. On the 2560px reference monitor, all three choices match when the
browser window spans the monitor.

`useScreenSizing` supplies `--desktop-fit-font-size` before paint in either fit
mode, refreshes it on resize, focus, and screen orientation changes, and removes
it when leaving a fit mode or entering mobile layout. Resizing a window on the
same monitor leaves **Fit to screen** steady. The layouts reflow at their actual
rem widths. Changing this setting affects presentation only.

`tokens.css` supplies desktop compatibility aliases for all three desktop modes
so fonts, panel sizes, and spacing follow the same scale. Spacing aliases use the
shared spacing tokens where available, sizes use quarter-rem steps, and fonts
use eighth-rem steps. Portalled tooltips inherit the aliases from the document
root. Mobile keeps the browser's 100% font size and uses the existing fallbacks.

New styles should use the regular spacing tokens and rem scale directly;
extend these compatibility aliases only when preserving another existing
mobile measurement requires it. Browser layout checks, rather than DPS
snapshots, verify sizing and mobile compatibility.

## Typography and resilient layout

The UI self-hosts the variable Noto Sans family through Fontsource as its
cross-platform Latin, Greek, Cyrillic, and Devanagari baseline. The active
locale selects the matching self-hosted Noto Sans TC Variable or Noto Sans KR
Variable stack for Traditional Chinese or Korean, while Latin still resolves
through Noto Sans Variable first. System sans fonts remain the loading,
accessibility-override, and unsupported-script fallback.

Layouts must remain usable when the web font is unavailable or overridden.
Text-bearing controls wrap instead of relying on English-label pixel widths,
flex and grid children use zero minimum sizes, longer content may grow row
height, and dense data tables keep one logical row while their cell contents
wrap within flexible columns. Buff and debuff cells may grow vertically when
their effect lists need additional lines. Fixed square dimensions are reserved
for icons and other non-text controls. UI icons are SVG components so their
geometry does not depend on the active font. Noto Sans is therefore a repeatable
visual baseline, not a layout requirement.

PC and mobile are explicit presentation modes over the same React state and
calculation components. PC retains the established wide grids and viewport-bound
Build and Rotation workspaces. Mobile uses normal document scrolling, compact
single-column panels, and horizontal item choosers. Rotation rows remain a
single CSS grid row in both modes; their flexible columns wrap long cell content
instead of switching the whole row to a card layout.
The production mode follows a `48em` viewport query. Settings always shows the
currently resolved PC/Mobile layout below the weapon selectors. The selector remains disabled
and dimmed until Dev mode is enabled, at which point it overrides the viewport
query until the user changes it again, without changing calculation or stored game data.

The long-term product direction is to accept complete character and gear data,
simulate rotations, compare alternatives, and recommend builds or rotations.

## Runtime overview

### Gear combination search

Each editable build offers **Find Best Combination** beside **Make Active**.
One disposable `gearOptimizationWorker` runs at a time, using a structured-cloned
snapshot of the rotation, environment, visible saved gear, and the build's stored
setup. Inner Ways, martial arts, weapon and armor sets, bow/ring set, and arsenal
remain fixed. Unsaved character-sheet setup overrides are not part of that build.
Default presets must be duplicated before searching.

The search dialog can maximize attunement, maximize relay, or replace
attunement. Relay fills current-tier relayed gear and projects lower-tier
unrelayed gear at the current breakthrough gear tier. For current-tier
unrelayed gear, the fully relayed version is used when every roll is at or
below its relay cap. The original is used when every roll is at or above its
cap and at least one exceeds it. Mixed rolls are tested both ways within the
loadout. Both versions use the same physical inventory slot in enumeration.
Equal DPS favors fewer optional relays. Maximizing attunement fills an
existing roll at its projected tier. Replacement assigns the selected roll
per piece using the gear definition's Weapon or Armor selector. It is mutually
exclusive with maximizing attunement. The worker groups and evaluates the
projected gear and returns original item IDs with the chosen optional relay slots. Completion or cancellation
after candidate search starts copies each equipped item whose projected values
differ. The new inventory items and their equipped IDs are saved together.
Original items and unchanged loadout slots keep their IDs. The armor replacement
picker shows the current path's attunements, or all pickable armor attunements
for Mixed.

`calculations/gearOptimization.ts` groups calculation-equivalent items, preserving
physical weapon multiplicity, and enumerates valid slot assignments. It rejects
more than 100,000 unique combinations. Empty slots are retained where no eligible
gear exists. The current equipment is always the initial best result.
Single-item swap DPS scores order the full search; these scores never prune
combinations or replace actual damage calculations.

Preflight classifies every assignment against the original baseline's conservative
timeline signature and samples up to three evaluations per cost class. Pure raw
stat effects are excluded from the signature because candidate sheets are resolved
through the shared character pipeline. Resource capacities, HP, setup mechanics,
and all other timeline inputs remain in the signature. Damage-outcome listeners
(including Insightful Strike), target-HP cutoffs, resource-regeneration effects,
and live collectors prevent reuse. The shared rotation variant evaluator resolves
damage with the complete candidate sheet; other candidates rebuild their baseline.
The estimate includes preparation and a 50% evaluation-cost margin. Searches whose
estimated total exceeds the saved Settings time limit (two minutes by default) are rejected;
zero disables both time guards. Each new search snapshots that limit. An elapsed-time guard also stops
an underestimated run and retains its latest reported best.

`gearOptimizationStore` holds transient progress and equipment for the Build view.
Live updates do not write persistent gear or invalidate comparison caches. Normal
active-rotation calculations, build measurements, and comparisons continue concurrently
in the existing worker pool; the optimizer uses its own disposable worker. Switching
builds or rotations updates normal results against stored equipment while the search
continues against its original snapshot. Only the optimizing build's live preview
uses the worker's best-so-far reading; it is never used as another build's comparison
baseline. Per-item comparisons are suppressed only for the optimizing build, so live
preview updates cannot launch comparison sweeps.
The searched build and shared inventory are protected against edits, including
cross-build item mutation. Other builds' setup remains editable. The name in the
Builds column shows progress; the action becomes Cancel. Completion or cancellation
terminates the worker and commits the latest reported best equipment once, refreshing
ordinary measurements for the saved gear. Only completed exhaustive runs guarantee the best
valid combination; interrupted runs display the best found so far. The run survives
tab navigation but is intentionally not persisted across reloads.

```text
JSON game data ─────────────┐
Browser storage ────────────┼─> React application state
User edits ─────────────────┘           │
                                       │ build immutable calculation bundle
                                       v
                              Persistent worker client
                              keyed priority queue
                                       │
                                       v
                              Rotation simulation worker
                              cached baselines -> variants
                                       │
                                       v
                              Central RotationMetrics store
                                       │
                         ┌─────────────┼─────────────┐
                         v             v             v
                       Main       DPS Breakdown   Rotation Editor

Active rotation snapshot ─> Disposable simulation workers ─> Simulation tab
```

The UI never needs a server request. Both workers receive structured-cloneable
bundles containing every value required for their calculation.

## Source layout

```text
data/
  skill/          castable and triggered skill maps
  dot/            damage-over-time definitions
  buff/           player effect definitions, including global always-on rules
  debuff/         target effect and encounter-state definitions
  innerway/       cumulative tier rules and triggers
  martial-art/    weapon talent arrays
  path.json       combat-path status, preset build group, eligibility tags, arsenal, and optional weapon locks
  preview/        selectable alternate game records, one folder per preview, plus the preview manifest
  rotation/       bundled default rotations
  build/          bundled default build presets
  gear.json       gear slots, item bases, affix choices, and attunement source tags
  boss.json       practice target display names, Dummy/Boss types, and attack patterns
  system.json     innate stats, non-level progression rewards, resources, and base-attribute conversions
  attunement.json attunement names, source tags, stat targets, and skill-match tags
  default-setup.json  first-load Inner Ways/food/Divinecraft and legacy build-setup fallback
  breakthrough.json  breakthrough-indexed level bonuses and enemy profiles
  arsenal.json
  bow-ring-set.json
  gear-set.json   weapon-set definitions and tier effects
  armor-set.json  armor-set definitions and tier effects
  food.json       setup choices and their effects
  divinecraft.json  Divinecraft choices, availability, images, and effects
  script.json      Script choices, images, threshold requirements, and effects
  stat.json

doc/
  damage-formula.md
  localization.md
  skill-data.md
  system-architecture.md

src/
  App.tsx                         application composition shell and cross-feature state
  application/                    cross-feature contracts, game data, persistence, and services
    gameData/                     path, skill, setup, martial-art, and preview registries
    persistence/                  storage keys, migrations, and application loaders
    results/                      shared calculation result presentation
    shell/                        eager notice and feature-boundary components
  assets/                         source path icons transformed at build time
  features/                       feature UI and feature-local behavior
    analysis/                     breakdown presentation
    build/                        build, gear, OCR, and setup UI
    character/                    character statistics and profile UI
    rotations/                    rotation editor and timeline presentation
    settings/                     settings UI
    simulation/                   simulation UI and lifecycle
    skills/                       skill editor UI
  schemas/                        runtime trust-boundary validation
  ui/                             generic, reusable, domain-agnostic UI primitives
    Button/                       reusable button variants and sizes
    Checkbox/                     native checkbox shell
    Chip/                         native inline-chip shell
    Dialog/                       controlled native-dialog wrapper
    NumberInput/                  bounded number input and commit helpers
    Panel/                        panel and panel-heading shells
    Select/                       native select shell
    Tab/                          selectable button state shell
    Tooltip/                      portalled hover/focus floating box
  i18n.ts                         locale resolution, message loading, and UI translation
  gear.ts                         persisted gear model and equipped effects
  readableRotation.ts             pure readable-sequence formatter
  types.ts                       character and enemy contracts
  data/statDefinitions.ts        stat labels, units, and defaults
  calculations/
    effectiveStats.ts            attack ranges and outcome rates
    statEffects.ts               fixed, formula, and effective stat pipeline
    damage.ts                    per-action expected damage
    rotationTimeline.ts          event simulation and state tracking
    rotationCalculator.ts        baseline, variants, metrics, and breakdowns
    rotationComparisonBundle.ts  the comparison variants a subject is measured against
    rotationWorker.ts            worker entry point
    rotationWorkerTransport.ts   worker pool, queue policy, and request coalescing
    simulationCalculator.ts      Monte Carlo run aggregation and percentiles
    simulationWorker.ts          isolated Monte Carlo worker entry point
    simulationWorkerClient.ts    per-run worker lifecycle and cancellation
    rotationMetrics.ts           result types and the category list

public/
  apple-touch-icon.png           home-screen icon, opaque, 180px
  favicon.ico                    multi-size icon for the automatic root request
  favicon.svg                    the icon, drawn on a plate, for surfaces that take vectors
  licenses/                      third-party notices copied into the build
  locales/                       generated per-locale runtime message JSON
  mask-icon.png                  solid silhouette, for surfaces that tint a mask themselves
```

The tree above is reached through two import prefixes declared in `aliases.ts` and
mirrored in `tsconfig.app.json`: `@` resolves into `src` and `@gamedata` into `data`.
`vite.config.ts` and `vitest.config.ts` share the same map, so the app, the tests, and
the calculation probes resolve a specifier identically. A string alias only matches on a
`/` boundary, which leaves scoped packages such as `@tabler/icons-react` untouched.
`import.meta.glob` is the one exception: Vite does not resolve aliases inside glob
patterns, so `src/gear.ts` and `src/application/rotationCatalog.ts` keep relative
patterns while still importing the same files by name elsewhere.

The icons in `public/` are generated from `script/logo/logo.png` by
`npm run icons:build`; `npm run icons:preview` draws the result at every size a
surface uses it, on a light and a dark one. They are checked in rather than built
during a deploy because they are part of the site's identity, not of a build.

The emblem is gold line art whose pale highlight measures 1.12:1 against a light
browser tab, where it is not visible, and no browser recolours an icon to
compensate. Every icon is therefore drawn on a plate of the same `#11131a` the
`theme-color` meta declares: that puts each tone of the artwork between 5.7:1 and
14.9:1, and because the plate matches a dark tab it disappears on one rather than
framing the emblem. The source is cropped to its ink first, which is most of the
emblem's apparent size, and each embed is palette-quantised, which is worth about
two thirds of the remaining bytes.

Combat-path icons live under `src/assets/path-icons/` and are imported with
`vite-imagetools` using `?w=56&h=56&format=webp`; production builds emit
optimized 56px WebP assets instead of copying the 512px PNG sources.
`gameData/pathIcons.ts` binds one icon to each `PathId` and is the only place
that names a source file, so `data/path.json` carries no image fields and the
selector renders straight from the `PathId` it is already iterating.

Script and Divinecraft selector images live under `src/assets/script/` and
`src/assets/divinecraft/`. `gameData/setupImages.ts` maps the filenames in game
data to imported WebP URLs using `?quality=85&format=webp`. Builds preserve
the source dimensions for responsive selectors and emit compressed, hashed
assets instead of copying the original PNGs from `public/`.

## UI layering

`src/ui/` contains only generic, reusable UI primitives. A primitive stays
domain-agnostic: it renders arbitrary children, owns no game or application
state, and imports nothing from application, feature, or domain modules.
Feature components own their local UI and compose primitives from `src/ui/`.
Application services own cross-feature behavior and may import UI primitives,
but feature modules must not import one another. `src/App.tsx` is the eager
composition shell: it coordinates shared state and renders features, while
reusable domain services live under `src/application/`. The dependency
direction is one-way: features may use application services and primitives;
application services must not import feature UI; UI must not import any of
those layers.

### Primitive contract (`src/ui/<Name>/{index.tsx, style.module.css}`)

A primitive owns reusable behavior and its base presentation in one folder.
When `index.tsx` grows too large to stay readable, the folder has room for
additional files (for example `types.ts`, `helpers.ts`, or subcomponents) —
splitting a primitive across files inside its own folder is expected and
preferred over growing a single file. A primitive renders arbitrary children,
owns no game or application state, and imports nothing from application,
feature, or domain modules.

The CSS module owns the same small, reusable set of rules as any other UI
component and consumes shared custom properties from the globally loaded
`src/styles/tokens.css`. Reusable appearance options are explicit primitive
props and local module classes rather than recreated global classes. For
example, `Button` owns primary, secondary, and danger variants, their hover
states, the small size, and an icon-only presentation that takes its block size
from the size it is combined with and centres itself, so an icon-only action
stands as tall as a labelled button of the same size. An icon-only button carries
its wording in `aria-label` and `title` rather than in text. A reset offered
beside a label of its own keeps the small circular dot of `stat-reset-button`,
because a bordered control the height of a labelled one would crowd that label. Its `data-button` marker exists only so domain
layout rules can target primitive instances; it does not provide a global
button-style fallback. `Panel` and `PanelHeading` expose the corresponding
`data-panel` and `data-panel-heading` hooks for stable application selectors
while their generated module classes remain private. `ButtonGroup` owns a set of
mutually exclusive options: it draws the divider colour as its own background
showing through a one-pixel gap, so neighbours are separated by a single line
however the grid wraps, and it gives every option an equal share of the available
width via `auto-fit` tracks with an `fr` maximum rather than a fixed column count.
`ButtonGroupOption` takes the option's name as its label and anything else as a
note beneath it, so the name carries the weight and the note steps down in size and
luminance; the two are never rendered as peers. Panels that present an image per
option instead of a name and a note are not option groups and keep their own
presentation.

`Tooltip` renders its floating box through a portal onto `document.body`, which
is what lets it escape a trigger's scrolling or clipping ancestors — a build
editor, a rotation table, a panel that scrolls on one axis — where a box left in
the trigger's own tree would be cut off at the region's edge or would escape over
whatever follows it. The box is `position: fixed` and placed against the
trigger's viewport rectangle, preferring above and falling below when there is no
room, and it is measured again whenever the page scrolls or resizes. Because
measuring needs the box to exist, it is rendered invisible for the frame before it
is placed. The anchor is a real inline-flex box rather than a `display: contents`
one: an element that generates nothing has no rectangle to measure and no pointer
events of its own to hang the reveal on, and the box is rendered only while the
trigger is hovered or focused. A consumer class may lay the box's contents out,
but it must not own the box's display or reveal: a rule keyed on the trigger can no
longer reach a box that is not inside it.

Domain-specific classes one layer above a primitive may still adjust layout
or context-specific appearance with the same design tokens. Primitives do not
expose a second custom-property theming API, duplicate token values as literal
fallbacks, or require global token bridges.

`src/ui/` sits above base normalization and below application layers in the
CSS cascade (`tokens, base, ui, layout, components, utilities`). `main.tsx`
must import `styles/index.css` before `App` so this declaration establishes
layer order before component CSS Modules are evaluated. Primitive defaults
therefore win over element normalization while application classes can still
refine them without specificity battles. The icon pack is
`@tabler/icons-react`, imported per-glyph at call sites; no new hand-drawn SVGs
are added.

Lint hardening is scoped to the folder and explicitly invoked after the root
lint pass: `src/ui/.oxlintrc.json` enables the `suspicious` and `pedantic`
categories on top of the root baseline through `extends`;
`src/ui/.stylelintrc.json` extends upstream `stylelint-config-standard` without
local rule overrides.

Icons never get a primitive: there is no `ui/Icon`. Call sites import
`@tabler/icons-react` icons directly so bundling stays per-glyph; the
`.tabler-icon` class in `styles/base.css` keeps them at `1em`. No new
hand-drawn SVGs are added.

## Localization boundary

`locales/translations.csv` is the canonical translation source. The extraction
script discovers UI message keys plus translatable JSON and stat labels, then
generates the locale manifest and one JSON file per locale under
`public/locales/`. At startup the application loads the saved user locale,
falls back to the browser locale when none was saved, and finally falls back to
English. Only an explicit user selection is persisted.

Localization remains on the main-thread presentation boundary. Workers,
calculation bundles, cache identities, stored builds, stored rotations, and
game-data IDs never contain localized values. See `localization.md` for the
catalog workflow and validation rules.

Damage, healing, and the per-second rates taken from them are presented by
`formatThroughput` and `formatThroughputDelta` in
`src/application/formatting.ts`, which take the active locale from
`getLocale()` and hand the digits to `Intl.NumberFormat`. Two rules are the
module's own rather than `Intl`'s. A thousand separator appears only once a
magnitude reaches `10000`, because a number already short enough to count at a
glance is not made easier to read by being split, and two figures of similar size
stop occupying the same width. The threshold is judged on the rounded magnitude,
so a value that rounds up across it is grouped like the number it becomes. And
a difference of nothing is written `0` rather than `+0.00`, because a sign on an
absent value is noise and would claim a direction the colour reads as no change.

A magnitude is shown to two decimals unless a call site asks for another, which
`BuildTab` does for a build's headline rate. Percentages, stat values, and
durations are not magnitudes a reader weighs against one another and stay on
`formatNumber`, which is not locale-aware. The distinction that matters is that
`Intl` rounds the shortest decimal representation of a value where `toFixed` does
not — `1.005` is `1.00` to one and `1.01` to the other — so the rounding a
difference is coloured by is read back out of a formatter rather than computed
separately, and it is read back in a fixed locale so the text stays parseable.

## Application and UI state

`App.tsx` owns the shared character state:

- final-value character stat overrides
- final-value attunement overrides
- reusable character profiles containing those override maps and Main-tab setup
- two equipped weapons
- selected combat path and its optional weapon lock
- build list, shared gear inventory, and one active build ID per combat path
- selected breakthrough profile
- globally resolved stats and derived stats
- the latest metrics published for the active rotation

Inventory and build sharing are independent. With inventory sharing disabled,
`visibleGearItems` returns only IDs assigned to the current path. Matching weapon
types and equipment references in shared builds do not grant inventory access.
Stored equipment references are preserved, but an item outside the current path's
inventory is unavailable there until inventory sharing or its placement changes.

Food, endurance food, Script, and Divinecraft are loadout-store state,
initialized from the active character's persistent storage and reloaded when
the active character changes. The Main selectors, character-stat preparation,
and rotation bundles consume the same selection snapshot; storage is only
persistence. Character-stat memoization depends explicitly on stat overrides,
settings (including weapons and breakthrough), equipped gear effects, resolved
build setup, these selections, and combat path. Path controls set eligibility and Inner Way picker grouping.
The Build and Main pickers list Curated, Experimental, Others, and Passive only
options in data-name order within each group. Every registered Inner Way is
selectable on every path. Selection validity, tier
conditions, and calculation are keyed by ID. Resolve this sheet before
fingerprinting the worker bundle: a new fingerprint cannot repair stale prepared
stats. Attunement has its own derived pipeline; global buffs/debuffs and
conditional combat effects remain rotation inputs rather than unconditional
character-sheet bonuses.

It renders seven tabs:

1. Main
2. Build
3. DPS Breakdown
4. Rotation Editor
5. Simulation
6. Skill Editor
7. Settings

The shell preloads the Rotation Editor module during idle time, on pointer entry,
or on tab focus. It mounts the editor only on the first visit, using the loaded
module immediately or showing the tab placeholder until the import resolves.
This lets the preview start without waiting for a Suspense retry. After that,
the editor stays mounted and hidden with CSS to preserve its local state.

Main, DPS Breakdown, and the simulation tab read the published rotation from
`rotationStore`, which is a zustand store read with selectors. They render the
latest published immutable metrics rather than calculating independently.

In PC mode, Build or Rotation Editor constrains the page shell to the visible
viewport. The header, tabs, and footer remain visible while the build manager
and rotation table use the remaining height and scroll internally. The
Rotation Editor keeps its header and one-row grid while cell content wraps, so
it does not introduce a horizontal scrollbar. Mobile mode and the other tabs
retain normal document scrolling.

### Rotation row windowing

The desktop editor windows the rotation step list from its first render.
Unseen rows reserve a fixed height until measured. Changing an estimate above
the viewport preserves the first visible row and its offset. Expanding a cast
inserts its action rows into the same window and measures them as they appear.
The editor indexes display entries once per resolved timeline, then filters
and sorts the visible entries when a cast expands.
Mobile uses the page's scroll and renders the list without windowing.

Heights are collected during the commit, once per mounted row, and again when a
row resizes through a `ResizeObserver`. Both paths coalesce into one state update
per frame. The `ROW_GAP` in the windowing hook must match the list's CSS `gap`,
or spacer padding stops reproducing the real rhythm.

A changed column set or viewport width can rewrap cells. Measurements belong to
one rotation and layout. The window remeasures visible rows after either changes
and estimates the rest as it does on first open.

Each display entry has a stable `displayEntryKey`, carried as `data-window-key`
on the rendered row. The final row is marked `data-window-last`, because
`:last-child` is now whichever row the window happens to end on. Scroll anchoring
and post-edit focus resolve authored step indexes to that key and call
`scrollToKey` first, so a target outside the current window is pulled into view
before its position is measured. Deleting a row still anchors to a neighbouring
_rendered_ row, which is correct because an anchor is only needed when the
deleted row was visible, and a visible row's neighbours fall inside the overscan.

When heights cannot be obtained at all — hidden, or a test environment without
layout — the full list stays rendered, so no row can disappear where layout
metrics do not exist. This is why the existing editor tests still exercise the
full list under jsdom.

The currently viewed build and active build are separate concepts. Only the
active build contributes gear stats, attunement, weapon and armor sets, bow/ring set, and
arsenal to calculations. The same
viewed-versus-active distinction applies to rotations; an edited rotation
publishes metrics globally only when it is also active.

### Optional editor extension

The public build has a generic, opt-in Discord sign-in route at
\`#/internal\`. Set \`VITE_ACCESS_ORIGIN\` to the HTTPS access service origin
without a trailing slash. Sign-in defaults to disabled. The authorized
view request includes \`includeCdn=1\`. The service supplies \`cdnOrigin\`
and is trusted to select the executable source. The host requires a distinct
HTTPS origin and checks both module and pack URLs against it. The
invitation is the only public entry point. Sign-in is independent of Drive
and UID import. Save drafts before leaving. With browser remembering enabled,
an allowlisted user can resume for up to 30 days. The sign-in service holds
a Secure, HttpOnly, partitioned cookie. Only a non-secret expiry hint lives
in local storage. On the invitation or plain rotation tab, the host restores
access in the background through a credentialed session request. The service
checks the exact editor origin, device expiry and current policy. The old
first-party cookie needs one final top-level handoff to migrate. Other pages
and shared links skip restoration. Sign-out revokes the remembered browser
and clears the hint.

\`src/access/redirect.ts\` consumes the return fragment before app startup.
Only a short-lived redirect verifier uses session storage. The bearer lives
in memory and goes exclusively to the configured access service. Host v1
accepts one authorized \`rotation.editor\` action. Only opening the dialog
requests the selected editor timeline with \`collectPlayback\` and loads the
signed module. The extension receives a local snapshot of worker frames,
resources, definitions, timings, and display helpers. When playback is
requested the baseline also supplies the encounter level, target maxima,
and cumulative damage at each scored hit. The total uses the same Mystic
Vitality adjustment as DPS. Individual skills use the Breakdown tab's
unscaled damage, component ownership, and category grouping. Seeking reads
the last sample at or before the cursor. When combat order breaks a
timestamp tie within the timeline tolerance, each cumulative sample
uses the latest hit time included in that sample. Selection changes
dispose the old mount. No build, UID, Drive credentials or rotation rows go
to the service. Logout, expiry and character changes clear access.

Keep all extension code, localized labels, catalogs, assets, and release
tools in the separate internal repository. Do not publish history containing
an earlier in-tree implementation. Release from a clean public base.

### Combat timeline event limit

Settings stores the rotation event limit separately from saved rotations under
`wwm-rotation-event-limit-v2`. It defaults to 6,000 processed combat events;
`0` disables the cap. Positive limits must be safe integers. The application
passes the selected limit into editor, baseline, comparison, gear-search and
graduation timeline bundles. It is part of their fingerprints, so changing it
refreshes calculations and editor previews. Exceeding a positive limit reports
an error rather than returning a partial timeline. Direct timeline callers that
omit the option retain the defaults (6,000, or 20,000 for outcome states).

The loader migrates v1 only when v2 is absent: 5,000 becomes 6,000,
while other valid caps, including Unlimited (0), are preserved. Invalid legacy
values use the new default. The v2 value takes precedence thereafter, including
an explicitly chosen 5,000. Legacy storage cannot distinguish an explicit 5,000
from the former default, so both migrate. A blocked storage write uses the
migrated value in memory and retries next load. Rotation records are unchanged.

Strength's Mixed and Pure Mhysa presets retain their combat start, 20 ms ping,
infinite Vitality and 300-second cutoff. Both model one supplied break.
Mixed attaches exhaustion before action 6 of the 40th Burning Heart and Pure
before the 73rd Snowbreak Spring starts. With legal General's Bane inputs
these land at 196.216809s and 206.621407s on the matching BT19 Fully Relayed
Min builds. For these creator presets, interpolate Qi thresholds at 0.01%,
40%, 60% and 70% of the time to the break. Repeat from 14s after the break
at the same depletion rate through the cutoff. Only Mixed reaches 60% again.

### Opt-in build optimization suggestions

The Build tab offers **Optimization Suggestion** immediately after **Find Best Combination**.
The result summary appears in the shared Messages popup; the full suggested affix
row is highlighted. Retune options use a green solid edge and adjustment icon;
new-item options use a gold dashed edge and dice icon. Hovering or focusing the
whole affix row reveals its hint, including the value area. A row with both options
shows both icons and edges. Nothing is assessed or marked
until the user clicks it. A disposable `buildSuggestionsWorker` snapshots the
viewed build, rotation, sheet overrides, and environment. Completed results remain in a page-memory cache per build. Switching builds or
tabs restores the unchanged build's advice without rerunning; reloading the page
clears it. Changes to gear, setup, rotation, or calculation settings invalidate
that build's cached result and terminate pending work. No suggestions alter saved equipment or the active result.

`calculations/buildSuggestions.ts` chooses the closest compatible non-test Default preset
from the current path's build group and martial arts at the current gear tier,
using the sum of absolute differences in overall affix counts. Ties use catalog
order. It excludes the path's `graduated` preset IDs, matching the build list's
Default versus Graduate labels. Relayed Default presets remain eligible.
Affixes are interchangeable between eligible slots;
no item is required to copy the preset's exact affix placement. Composition matching
uses `suggestionAffixKey`, based on the damage pipeline's `mainAttributeForWeapons`:
Min/Max Void Attack count as Min/Max of that weapon pair's primary attribute.
This normalization applies to preset selection, completed allocations, shared
counts, row changes, and retune comparisons. Legal recipes retain existing raw
affix names when equivalent; saved gear and the measured values are not rewritten.

Reroll suggestions describe a complete replacement item: one legal base affix and
four legal additional affixes, all at the maximum relayed value for the item's
level. Type, level, rarity, and attunement stay fixed; the new item is relayed and
has no previously retuned row. The search enumerates all base/unique-additional
combinations from the selected preset's stat mix, including base-plus-additional
copies of the same stat, and enforces the existing exclusivity rules. It keeps
matching additional affixes in their existing positions to avoid duplicate
permutations.

`presetCompletion.ts` allocates legal whole-item recipes across every equipped
item to match the selected preset's affix counts exactly. Its memoized constraint
search uses remaining stat counts and item slots, picks the most constrained
remaining item, and prunes impossible per-stat capacities. Recipe order prefers
retaining existing rows. If the preset cannot be completed with these gear types,
no local reroll recipes are offered as a substitute. The Strength Double Min
chestpiece pairs Min Stonesplit Attack with Precision. Precision preserves the
minimum attack build's Stonesplit range and can clear Steadfast Devotion's
Final Critical threshold.

Each qualifying reroll candidate must have a concrete completed allocation.
Completed-build DPS ranks these allocations through the shared gear evaluator;
ties prefer closing more current deficits and then the larger immediate gain.
Selecting an item freezes its full recipe for subsequent completion checks, so
canonical rerolls are supported by one jointly feasible completed build. Alternative
item locations also require a completed allocation, but are mutually exclusive
choices rather than extra canonical actions. The result carries the completed
allocation separately from the subset of immediately recommended upgrades.
This is a constrained sequential search, not an exhaustive global DPS optimization.

The planner first protects every copy up to the preset quota at each step.
Both retunes and rerolls may spend surplus copies. If this route leaves deficits,
a second search can temporarily deepen an existing deficit with a reroll.
It still protects satisfied quotas and cannot increase total count distance.
If replay loses a needed original copy, retry with losses of that stat forbidden.
Only use the coordinated route if its actual actions finish closer to the preset
than the protected route. Hypothetical future recipes do not count as progress.

A numbered step is defined by the complete net change in normalized counts,
including removals and multiplicities. An unused slot can substitute for a step
only if it makes the same change and fits the other fixed recipes. Reserve each
physical item for one step. Replay the numbered sequence with each substitution
and all combinations of earlier choices, checking the gain threshold, count
rules and completed allocation. Use the highest measured final DPS among these
combinations for the primary locations and combined gain. A cheaper partial
retune remains a separate item-level preview and does not fulfill a whole step.

After selecting a qualifying completed-item recipe, the planner applies its action
only to a temporary build and recalculates every remaining item. A cheaper retune
can be offered as a partial alternative; it does not change the full recipe in
the reroll allocation. If a qualifying retune reaches the same normalized base
and additional-affix multiset as the full recipe, the planner recommends only
that retune, ignoring row order and value-only relay differences. If only a partial
retune qualifies, its destination must still be retained in the completed recipe.
Each physical item has at most one planned action. No canonical action may improve DPS by less than
`optimizationSuggestionMinimumGain` in `data/internal-settings.json` (initially
`0.003`). This threshold applies to the actual item change against the preceding
temporary build, not to the completed-build DPS. Items below the threshold may
remain part of the future completed allocation without being recommended now.
An empty/zero-DPS rotation produces no suggestions.

The shared target is the positive net count difference between the final temporary
build and the original, with both counts capped at the preset's target. Temporary
surplus copies used for relocation are not advertised as additional deficits to
fill. It is not a count of highlighted rows or a sum of all affixes on new items. Replacing a weapon with zero Min Physical Attack copies with a base-plus-
additional Min Physical Attack recipe contributes two copies. Removing an existing
copy is accounted for before calculating the net target. Alternative locations must match a specific step. Eligible locations are
counted once per physical item, even if its recipe adds two copies or a retune
alternative is also shown. The complete recipe includes relayed maximum values,
but reroll changes and row highlights include only affix-type changes. Retaining
an affix with a higher value does not mark that row for rerolling. A recipe that
only increases values, or rearranges an unchanged affix multiset between base and
additional positions, does not produce a reroll suggestion.

Alongside a full replacement, a qualifying one-affix retune is retained as a
cheaper partial alternative, even if its immediate gain is larger. Both have
separate ranges and count contributions; the UI does not attribute a threshold
bonus exclusively to the item arbitrarily evaluated second. A retune
need not deliver every stat or copy in the full recipe: the range hint asks the
user to recalculate after choosing an alternative. Retunes obey the existing
unrelayed, locked-row, retune-pool, duplicate, and exclusivity rules. Their added
affix must be retained in the same item's completed recipe. They change only
the selected row, using the agreed relayed maximum for its new value. Applying a
hypothetical retune records its turned-affix index, preserving the normal lock
semantics for subsequent evaluations.

Full recipe tooltips list the base and all four additional affixes and their
values, with stat names highlighted in bold. Each option states its net added
copies beside the shared plan totals. Changed current rows are highlighted; the
whole row reveals the complete comparison, including its value area. These are
alternative actions for one item, never instructions to apply both. Gains belong
to the stated sequential context and must not be summed as independent upgrades.
The result's `order` records canonical actions for replay; the Messages popup
lists these numbered steps, and the matching affix hints display their step number.
Alternative locations reference the primary item through `alternativeFor`.
They share its number and appear together under that step in the summary.
Selecting a cheaper partial retune is a different branch; actual
gear edits invalidate the cached plan and require recalculation before proceeding.
`suggestionGains.ts` measures the combined numbered plan directly from its actual
final gear against the original gear; it never sums or averages marginal percentages.
Each item's `gainRange` is the minimum/maximum marginal DPS gain across compatible
earlier changes. A subset graph enumerates at most 256 states for eight canonical
items, retaining only safe, qualifying orders that can finish the numbered plan.
Reachable dead ends do not contribute bounds. The original `gain` remains the
chosen order's marginal value for replay verification; the UI renders the range,
collapsing bounds that round to the same displayed value.

Unselected locations and cheaper retunes are separate branches. Their ranges are
measured alongside compatible prefixes of the numbered plan, checking the shared
step identity, preservation rules, gain threshold, and a feasible preset completion. A
partial alternative also retains its offered comparison context. These ranges do
not imply that every alternative can be combined or that their gains should be
added. The combined headline covers primary numbered actions only; an alternative
requires recalculation. Every range and combined value uses the central candidate
evaluator and stays as a decimal ratio until formatting. Actual equipment edits
invalidate the cached plan.

Attunements and aggregate counts have no automatic warnings. The shared candidate
evaluator is used by inventory search and suggestions, reusing a timeline only
under its conservative signature. Event-changing candidates rebuild through the
ordinary calculation pipeline. No duplicate UI damage formula or skill-specific
optimization calculation is introduced.

All bundled rotation presets explicitly store ping, including the empty planner
preset, so changes to Settings ping do not change their timelines. Most use
40 ms, including the Might dummy preset.
Preset ping is displayed in a disabled input with muted text. A custom rotation inheriting
Settings shows the current default as a muted input placeholder.
Custom rotations can override ping; an explicit override uses the Main tab's
modified-field highlight and reset control. This feedback is local to the
ping field and appears while typing, before committing or rebuilding the
timeline. Reset removes the override and
returns to Settings ping. Editor worker calculations update silently without
a calculating-status message. Both ping inputs keep local drafts until Enter or
blur, then clamp to 0–999 ms; a blank custom rotation field inherits Settings.

Bundled rotation presets are immutable editor sources. Switching, activating,
or creating another rotation only writes the current editor content back when
the previous entry is user-created.

Build and rotation activation are stored independently for every combat path.
A single parent-owned path transition resolves the destination path's compatible
build and rotation before changing any visible state. A missing or incompatible
saved selection falls back to that path's configured default. The transition
invalidates the previous calculation batch, forgets every cached calculation,
installs the path, martial arts, build, and rotation together, then lets the
normal fingerprint schedule start a replacement batch. Forgetting reaches the
store and the workers, because a worker's baseline and editor-timeline caches
exist only inside the worker holding them, so terminating the pool is the only
way to release that memory. A fingerprint covers the whole bundle, so another
path's results can never be read as this path's, and nothing reaches for them
once the path has changed; keeping them would only spend memory. A transition
resolving to the path already selected, as choosing that path's martial arts
does, changes no fingerprint and so forgets nothing. The Rotation Editor remounts
at this path boundary; it does not reconcile the new path through a later child
effect. Calculation fingerprints explicitly contain the ordered pair of equipped
martial arts, so otherwise identical rotations from different martial-art
selections cannot share cached results.

Rotation editing uses a separate baseline-preview schedule. Input changes render
immediately while a short debounce coalesces rapid edits before constructing and
fingerprinting the worker bundle. A matching main-thread baseline cache entry is
published without recalculation; a cache miss is queued as low-priority worker
work. Results enter the cache when completed, but only the latest requested
fingerprint may replace the editor preview. The previous completed preview stays
visible while newer work runs. A previewed result records the calculation context
it was produced under, so the toolbar can tell a result that still describes the
current inputs from one a pending calculation is about to replace. Until such a
result exists the toolbar reports the calculation rather than a zeroed result,
because a total of zero reads as an answer where there is not one yet; once a
result exists it stays on screen while its replacement is calculated.

A calculation status is reported in two variants: with the fraction it measured,
or without a percentage when the calculation publishes no intermediate steps. A
baseline reports no steps, so it is described as under way rather than as stalled
at zero percent; a comparison category reports the fraction of its variants that
have settled, counting a dispatched variant as part-settled by the progress it
reports, so a category does not read as stalled while its first variants run. Both are the same primitive, given a progress or not given one, and the
wording is shared by every caller, so a status reads identically wherever it
appears. The stats tab and the rotation toolbar therefore describe the same
pending baseline the same way. The editor never requests comparison variants;
active-rotation comparisons are requested only while the Main tab is visible.
Manual event rows expose their authored start time as an input. Entering a time
switches the event to explicit battle-relative timing while retaining its old
anchor only for editor navigation; the previous/next event controls remove that
explicit time and reattach the event to the selected action. Switch Martial Art
and Delay are presented as Action options, named "Action: Switch Martial Art"
and "Action: Delay" to match that group, and keep their existing start-only and
sequential semantics. The step picker groups options by skill category, listing
each equipped martial-art category, then Mystic, General, and Mechanism, ahead of the Events
and Action groups. Battle-start markers and persisted starts are limited to ordered
or live-attached rows; fixed-time rows cannot establish the fight-start anchor. The
rotation portion of the fingerprint includes its resolved ping, steps, target HP,
practice target, group size, enemy count, Infinite Vitality, battle-start anchor, and event-time
reference. A rotation step stores its selected interrupt point and optional
forced hit outcome alongside the skill ID. The editor displays the resolved
cast duration as a numeric label and places both controls in the Modifiers
column. Damage routes offer Force Affinity, Force Critical, and Force Miss.
Healing-only routes offer Force Critical and Force Miss. When loading a rotation,
legacy timing IDs migrate to the owning
skill and its selected point. A legacy ID on a timing point uses the base
skill's action schedule and filters actions at the cutoff. Only routes that
specify a separate cast definition reconstruct the historical schedule.
Interrupt validation compares the cutoff with ordinary recovery, using
component-local times for conditional components such as Drunken Poet.
Duration-controlled skill steps use the same authored input for
editor display, anchor timing, sequential scheduling, and any named tracked
effect; an omitted bounded input uses its configured maximum, and required
inputs reject duration-less authored/imported steps. Their data-defined cap is
applied before those consumers. Triggered
skills may name a source effect to keep a delayed chain bound to its original
application. Its display name is intentionally excluded because renaming cannot
change a calculation.

Rotations may optionally store a target maximum HP. Without one, the target HP
state defaults to 99% but damage does not deplete it. The centralized baseline
calculation then walks damage actions in timeline order, subtracts each resolved
damage result, and publishes target-HP snapshots with the worker timeline. Rows
and actions without damage inherit the most recent target-HP ratio instead of
falling back to the timeline's initial 100% state. Self
HP, target HP, and target Qi are distinct timeline states. Qi reaching zero
applies Exhausted; the debuff's data-defined `"expire"` action restores Qi when
the current application expires, so duration refreshes remain authoritative.
Attached manual events can target either a skill action or a fixed-time Take
Damage action. The editor keeps the attached event immediately before its
anchor in stored rotation order, while timeline sort order determines whether
its effect resolves before or after the selected action at the shared timestamp.

Auto HP has been removed. Loading or importing a legacy rotation discards its
`autoHP` flag while preserving authored HP events, target maximum HP, and the
fight-start anchor. The simulator does not infer HP changes from future rotation
duration. Target HP follows explicit HP events or damage against a supplied
maximum HP; otherwise it stays at the ordinary 99% default.

Each rotation stores a `targetType` practice target selected from `data/boss.json`.
That file is the single source for a target's display name, its `Dummy`, `Boss` or `Player`
type, and its attack patterns. The removed `dummyAttack` flag is the former
two-value form of this setting; a stored `true` migrates to `DummyAttack` and any
other value to `Dummy`, so previously saved rotations keep their exact timeline.
The timeline exposes the resolved target to data as the `targetType` requirement
target, letting a definition gate itself on the encounter rather than on a
skill ID. Player uses `vsPlayerDmg` and has no default HP or Qi. All dummy and boss profiles use `vsBossDmg`. Gate NPC-only actions, triggers and modifiers by negating the Player category. A Boss category check excludes dummies.

The fight-start anchor is also the boundary for anything put on the target. The
event loop sets one `battleStarted` boolean when it reaches the anchor; target
`apply`/`extend` actions, trigger-driven target applications, data requirements,
and conditional sub-action selection read that same live state. Requirement
checks do not traverse source rows to determine combat status. A delayed
follow-up from a prepull cast can apply target effects after battle starts;
`sourceRowId` retains its damage ownership and causal associations independently.
When the anchor names one action inside a step, the fight opens on that action's
resolved time before damage or target-effect actions sharing that instant,
including timed encounter effects and delayed follow-ups from other rows.
Earlier events processed before the anchor remain prepull. Prepull damage markers
remain in the timeline. Damage and replay markers are skipped before combat
ordering and hit resolution, so they consume no hit rolls, advance no expected
outcome stacks, and do not dispatch hit listeners, damage-outcome triggers,
hit counters, damage recordings, or on-hit recovery and resource rewards. This
includes weapon-set buffs and Morale Chant's damage-triggered stacks. Direct skill
self effects still apply. Each damage action reads the live battle state, so a
delayed hit from a prepull cast can trigger these effects after the anchor opens combat.
A self effect can require `battleStarted` to exclude prepull, such as an
in-combat hit counter. A release selected before its anchored first hit can
choose an out-of-combat route and retain it once the hit opens combat.

A target's `attackPattern` array declares its generated Take Damage events. Each
entry records `sourceSkillId`, `range` in metres, `firstDelay`, `interval`,
`count` and `damage`. The first occurrence lands
`firstDelay` seconds after battle start, repeats every `interval` seconds, and
lands `count` simultaneous hits of `damage` each. Several entries repeat
independently, so a future boss can mix cadences. An empty array never attacks.
Dummy skill 92032108 strikes twice for 200 each at 5.5 s and every 6 s
thereafter. With Distance Evaluation enabled, both hits require a distance
of at most 5 m at impact, including movement during Dodge. A miss keeps
the attack schedule and generates no damage or defensive response.
Manual Take Damage events and Lantern splash use their own rules. Generated rows carry
`automatic: "targetAttack"` and stop before Battle End. A Take
Damage event overlapping a skill tagged `AvoidsTakeDamage` resolves to zero and
does not fire take-damage triggers; the cast interval includes both boundaries,
so a zero-cast-time avoidance skill protects its exact timestamp. A manually
authored zero-damage Take Damage event still fires defensive responses and the
ordinary take-damage lifecycle. Other Take Damage events use the ordinary Self
HP and take-damage trigger pipeline. With `infiniteVitality` enabled, the timeline still tracks and displays
Vitality costs, gains, and regeneration, including negative balances. Vitality
costs never block a cast in this mode, and a deficit at Battle End leaves
Mystic damage unchanged. For finite Vitality the editor flags the first cast
whose resolved cost exceeds the balance immediately before payment, even if
regeneration later covers the deficit. Seasonal Edge allows any attainable
route to fund the rotation. Taking every possible Yield maximizes the balance
at every spend. This warning does not change the ending-balance damage rule.

Every normalized rotation stores `enemyCount`, a positive whole number defaulting
to one for new and legacy records. The Rotation Editor places Enemy Count before
Ping; edits commit on blur or Enter, persist with the rotation, and participate
in worker fingerprints. The timeline exposes it as a numeric requirement for
Light Anew and Song of Tang; it does not multiply total damage.

Every normalized rotation also stores `groupSize` as `1`, `5`, or `10`, exposed
in the editor as Solo, Team, or Group. Missing and invalid legacy values migrate
to `1`. A skill with `group: true` multiplies its reported healing by this
recipient count, while only one copy enters the tracked Self HP state. A
`target: "player"` application instead allocates one independently expiring
effect copy to self first and then to teammates. Once every represented player
has a copy, reapplication replaces the copy with the least remaining duration.

Every normalized rotation also stores `divinecraftDamage`, a boolean exposed in
the editor as a checkbox after Ping. Unchecked, the selected Divinecraft
contributes only its stat bonus and healing trigger; omitted records mean damage
applies. The flag is passed to `selectedSetupEffects` as an override rather than
being read from the timeline, so every setup comparison variant built for that
rotation inherits it. The rotation participates in the worker fingerprint as a
whole, so toggling it invalidates cached results.

Restoring Blossom extends `criticalHealingBuff.ts` with joint caster/recipient
stack marginals. Each recipient retains its Nurturing count/expiry paired with
the shared Concentration count/expiry and Ivorybloom retention expiry. This
preserves the correlations needed for healing without enumerating all party
stack combinations. Identical states merge without discarding probability.
The live shared resolver calculates healing, updates Self HP/overheal collectors,
and advances critical-heal state for subsequent events. Comparisons resolve
their own critical probabilities and Inner Way selection; rate-only shortcuts
exclude these stack-sensitive entries. The Rotation Editor displays expected
Self Nurturing and caster Concentration through its existing buff plates.

Deluge's Dew meter uses the same numeric resource ledger and displayed-resource
columns as the other paths. Required direct costs reuse ordered readiness waits;
queued gains continue during the wait, and comparisons rebuild their own resource
timeline. Accepted skill-start triggers initialize Mending Loom's hidden counter
and grant its cast refund. Actual direct spending emits a targeted accumulator
event, and threshold settlement uses the existing triggered-skill path. The
healing calculator adds fixed Max-HP recovery after its ordinary attack-based
term, preserving one outcome/event for their sum. Limited-recipient healing
uses the same live calculator, Self HP meter and overheal collectors. Dew's
separate in/out-of-combat natural rates use the shared integrator and modifiers.
Herbal Resonance's parent-bound resource carrier owns its exported clock;
removing the parent cancels the child's pending periodic rows. See
[Dew and Mending Loom](skill-data.md#deluge-dew-and-mending-loom) for source
boundaries, confirmed timings and the agreed ally limitation.

Timeline construction records an auditable numeric-resource ledger alongside
the first sorted row. The worker uses the ledger's consumed and final Vitality
to apply any rotation-wide Mystic damage sustainability correction only to the
published total damage and DPS. Action breakdowns and the Rotation Editor keep
their original calculated values; the UI does not independently derive or
apply this correction.

Permanent setup `resourceRegenerationBonus` entries are consumed by the existing
natural-resource integration loop. `calculations/resourceRegeneration.ts` splits
constant-rate spans at a fraction-of-cap threshold, including crossings caused
by simultaneous drain. Direct resource actions remain separate. Comparisons
with these bonuses rebuild the timeline because a changed resource maximum can
move the threshold and alter subsequent spending and damage.

Current martial art and physical weapon are timeline state as well. They start
from the left equipped martial art, change automatically at the start of each
castable `MartialArts` skill from that skill's data fields, and remain unchanged
through General, Mystic, and triggered skills. A start-only Martial Art event
can switch them explicitly before a cast. Ordinary requirements can inspect
both values, and rows and actions snapshot them so a Mystic follow-up such as
Ghostly Step - Umbra Dodge can dispatch weapon-specific damage definitions.

## Chance-applied periodic damage

Chance-applied DOTs reuse the trigger application and periodic event scheduler.
Action chances can be numeric or use the existing `switch` value resolver against
current requirement state and active condition flags. Both expected and sampled
paths resolve the same value; simulation timeline-rebuild detection recognizes
object-valued chances as well as numeric ones.
The data-defined `onMaxStack` consume-and-trigger transition runs synchronously
inside both ordinary and trigger-driven effect applications, removing state and
pending ticks before queuing the burst. The expected tracker uses the same
threshold predicate, resets only threshold-reaching branches, and weights the
normal triggered damage skill by the resulting burst probability.
Existing `time: "expire"` actions also support chance-triggered damage. Concrete
expiration schedules have a latest-generation identity so refreshes to the same
timestamp cannot duplicate actions. Natural expiration is validated before state
pruning, independently of other actions at that clock boundary. Expected DOT
branches keep one pending expiry wakeup per effect, selected from sorted list heads.
Applications, branch release and tiny-state merging update that wakeup in place.
When it fires, matching owners supply their current probability, and the next
live expiration is scheduled. Live expiry actions
reuse the effect-action executor without publishing an expiration-check row.
`ExpectedPeriodicTracker` extends the outcome-probability infrastructure with a
distribution over stack count, shared expiration, damage owner, and temporary
branch identity. Within each branch and owner, stack-indexed sorted lists hold
expiration and absolute probability; inactive mass is a scalar. Applications walk
stacks downward, scale failed applications in place and aggregate successful mass
into one new entry per destination stack. Indexed linked lists backed by shared
numeric arrays recycle slots without allocating per-state objects. Packed arrays
remain available through the diagnostic `expectedPeriodicStorage` input.
Tiny-state compaction collects only released rare states and groups them by stack
count across owners and deadlines. Only entries that
actually merge are removed and rebuilt in the recycled arena; significant and
singleton states retain their storage. Empty stack lists are removed. Stack traversal
order is cached until a stack list is added or removed, avoiding repeated sorting
during tick, expiry, and damage-snapshot reads. Source probabilities remain a
mixture while expiration and pending-tick fields are averaged; stack counts stay unchanged.
Branch release merges sorted lists with one forward cursor and a direct-tail
fast path for current-expiration follow-ups, avoiding repeated prefix searches.
Exact-cadence states also carry maps of next-tick timestamps to absolute
probability mass. Cadence does not affect the supported application, threshold,
or expiration transitions, so states with different cadences share those
transitions while their tick schedules remain exact except for tiny-state
weighted-time merging. The expected
timeline contains the union of possible ticks, with separate damage and hit
weights. These finite probability branches do not consume the ordinary-event
loop budget. Without the tiny-state approximation described below, the DOT's
marginal stack distribution is exact; downstream
expected-state calculations use marginal hit weights, not a joint distribution
of every proc, resource cap, and other random buff. Simulations instead rebuild
concrete timelines, including on-hit resource gains. Damage and proc draws occur
in chronological execution order, once per action/application, without replay.
Bitter Seasons reuses this tracker for the longer-lived defense debuff applied
by the same chance roll as its Poison. Action snapshots carry weighted damage-effect
alternatives, and the central damage formula evaluates each stack outcome. Linked
Poison ticks condition those weights on their own cadence/lifetime, preserving the
proc correlation without introducing a second probability engine. The linked
debuff also uses the shared tick clock, avoiding per-application cadence maps.
Inclusive final
DOT ticks are honored in expected and sampled timelines.
Selecting or comparing an Inner
Way that can add these events must rebuild the timeline.
The distribution is partitioned by temporary branch identity inside each effect's
tracker. A conditional post-burst application detaches and transforms only its
partition; unrelated partitions retain their states, cadence maps, and merge
indexes. Ordinary applications still transform all partitions. Releasing a branch
merges only its states into the unconditioned partition, preserving absolute mass,
expiry, cadence and owner. Clock-driven ticks and expiration queries inspect all
applicable states; this is not a global joint-probability engine for unrelated
buffs or resources. `tests/periodic-branch-isolation.test.ts` covers overlapping branches,
conditional chances, owner-specific expiration, and probability conservation.
`script/probe/benchmark-fivefold-bleed.mjs` measures timeline runtime, output rows,
peak combat states, and executed tick/expiration checks for dense distinct-cadence hits.
The exact factorization reduces transition overhead without pruning rare outcomes.
Weeping Blood and Qingyi's Poison opt into `periodic.expectedTickAlignment: "battle"`.
Linked outcome machines use the same setting for 潮湧.
Expected timelines use one shared cadence at battle seconds 1, 2, and so on,
with one probability-weighted DOT row per active boundary. New applications wait
for the next strictly later boundary; refreshes retain it. Expiration and threshold
times are not rounded, and expired or consumed branches contribute no tick mass.
Battle-aligned trackers store one shared tick cursor, not per-state cadence maps.
Each active state's probability supplies tick mass directly. A scalar pending
probability excludes newly applied mass at the current unprocessed boundary;
it scales with conditional transitions and clears when the shared clock advances.
This preserves same-timestamp refresh/application ordering without individual tick
timestamps. Exact-cadence expected trackers retain their weighted cadence maps.
This deliberately approximates tick timing and downstream DOT-sensitive effects,
but the grid alone does not approximate stack/expiration transitions or conditional burst probabilities.
Sampled timelines ignore this option and retain exact periodic cadence.
The generic exact-cadence path remains available for other periodic definitions.
Shared-clock expected trackers additionally merge released states below `1e-5`
probability when stack counts match, regardless of expiration time or damage owner.
The merged state preserves total mass and source ownership and uses the weighted mean expiry;
temporary conditional branches remain isolated until their follow-ups finish.
Superseded expiration wakeups are removed, not merely left to fire with zero mass.
This approximates expiry timing and can affect later stack/trigger transitions;
it never prunes probability. Exact-cadence trackers use the same rare-state policy;
sampled simulations are unchanged.
See [tiny-state merging and its benchmark](rotation-event-loop.md#tiny-expected-state-merging)
for the diagnostic opt-out, rounding rule, and measured accuracy.
Expected DOT scheduling keeps one pending tick wakeup per active effect. Applications
update that wakeup's time/causal ordering instead of rebuilding future tick rows.
Only when it fires is the current tick probability resolved and a damage row emitted;
the scheduler then selects the next eligible tick. This also supports exact cadences
without enumerating their entire future union. Both tick and expiry wakeups retain
the active-effect identity so removal/reapplication cannot revive stale schedules.
These internal checks do not consume the ordinary trigger-chain safety budget.

Ordinary and sampled DOTs also retain only their next tick. A completion marker
after its actions schedules the following tick against the current expiry.
Cadence-preserving refreshes update the pending tick's ownership and ordering
through retained queue references, without enumerating future ticks or scanning
the entire queue. Resetting cadence or removing the effect invalidates the old
successor chain. See the [event-loop reference](rotation-event-loop.md) for
same-time ownership and expiry boundaries.

Threshold and expiration bursts retain a temporary expected-state branch identity
until their damage triggers finish. Reapplications to the originating DOT operate
conditionally on those branches, preserving the consumed/expired-state correlation
without weighting the burst probability twice.
The optional data-defined `onMaxStack.triggerTags` adds skill tags to the spawned
instance only. This lets normal damage-trigger requirements distinguish a
threshold burst from an expiration burst of the same skill without duplicating
its damage definition.

Recurring effects use the same event-loop endpoint as ordinary actions. Battle
End excludes damage at its timestamp. Without Battle End, completing the last
ordered item ends combat, after same-time final actions and causal follow-ups.
A trailing explicit Delay extends this window; DOTs, triggered skills, replays,
and generated target attacks cannot extend it. No feedback-suppressed cutoff pass
is needed.

## Prepared attack comparisons

Comparison variants that reuse combat events can reuse per-hit damage expressions.
`damage.ts` prepares the physical and four attribute channels plus the four outcome
routes from the ordinary damage formula. A comparison-local cache retains those
expressions while the shared stat pipeline supplies each variant's effective
attack ranges and outcome rates. The cache is used for attack/rate stat variants and includes all fixed formula inputs,
including penetration, bonuses, attunements, dynamic state, and resolved effects;
formulas reading mutable attack/rate inputs bypass it. Expected-effect mixtures
and recorded damage retain the ordinary sequence traversal and ordering.
Each prepared hit caches four outcome channel vectors. When only outcome rates
change, evaluation resolves the shared rate rules and reweights those vectors
without repeating attack, penetration, multiplier, or zero-clamp calculations.
Changing an effective attack endpoint or effective critical damage rebuilds all
four vectors. The existing fixed-context cache still invalidates other multipliers
and dynamic state. Rate-dependent buffs and recorded damage continue through the
ordinary sequence; this shortcut does not freeze their probability state.

For attack-only variants, `rotationDamageResponse.ts` additionally accumulates an
affine rotation response with separate minimum/maximum coefficients for all five
channels. Preparation is lazy and cached privately against the original worker
baseline. Outcome mixtures and replay source contributions retain their weights;
Mystic contributions retain the baseline Vitality scale. Evaluation uses the
baseline damage plus the dot product of attack deltas and the coefficients.
The response records physical defense-floor, zero-clamp, and attack-range normalization bounds.
Both sides of attack normalization are supported, including maximum attack that
follows minimum attack. Void minimum/maximum deltas contribute to the equipped
primary attribute. The response records separate weighted bounds for normalization
before and after adding Void, preserving whether each maximum follows its own
endpoint or the minimum. Void and ordinary attack can change together within
those bounds. Raw-sourced talents can remain eligible when their resolved
amounts are identical, such as already capped bonuses. Dependency strings are indexed
once per original baseline, visiting shared objects once. Attack and rate eligibility
checks query that index instead of traversing the baseline hits separately for every
changed input. Only string values are indexed; object keys do not count as references.
Variants crossing those bounds, formulas depending on changed inputs, healing or
accumulator timelines, changed non-attack stats, and combat-changing variants use
the existing calculator. Published/cloned baselines lack the private response and
also use the existing calculation. Aggregation can change floating-point addition
order; it does not change the baseline or sampled damage formulas.

Critical and affinity damage-bonus variants retain the existing per-action
calculation. The main-page comparison workload does not request direct variants
for these bonuses, so the rotation response does not prepare dedicated coefficients.

Pure damage-boost attunement comparisons use the same private rotation response.
Each matching hit contributes `damage / (1 + attunementBonus)` times the data-defined
bonus multiplier; recorded replays propagate source coefficients. A single changed
attunement is eligible only when its definition changes damage bonus alone and the
shared multiplier stays positive. Pure physical/formless penetration attunements use coefficients prepared from
the same per-hit outcome formula, with intersected bounds for resistance branches
and positive physical penetration multipliers. Branch crossings and mixed-stat
attunements retain the ordinary calculation. Unmatched tags contribute zero.

Rotation-wide rate comparisons reuse the same private damage response. Eligible
baselines group outcome coefficients by fixed stat context and rate rules;
guarantees, caps, and restricted routes resolve once per group through the ordinary
rate function. Shared stat preparation applies each variant's ordinary/effective
rate deltas and verifies that non-rate damage inputs remain identical. Replay
source weights and Mystic Vitality scaling propagate into the group coefficients.
The result adds weighted rate differences to the original baseline damage.
Hawkwing, Concentration, seasonal state, expected-effect distributions, healing,
accumulators, rate-dependent formulas/conversions, and combat-changing variants
retain sequence/full calculation. Group preparation and eligibility are lazy and
baseline-local; repeated eligible comparisons traverse groups rather than actions.
Floating-point aggregation can change the last bits of comparison results.

## Runtime Inner Way damage ownership

Skill and DOT `damageGroup` metadata names an Inner Way owner. Timeline construction
creates one read-only `damageGroup` row for each such selected Inner Way, even with
zero procs. Generated actions use that group's stable row ID as their damage owner;
they do not retain the attack that caused the proc for attribution. Fivefold Bleed
shares its owner across DOT states, threshold bursts, and expiration bursts, so
equivalent probability states from different attacks can merge. Temporary branch
identities still preserve conditional post-burst behavior.

The shared calculator credits group totals instead of cast totals without changing
combat timestamps or formulas. `rotationDisplay.ts` places non-expandable group
summaries after the regular rotation list. Group-owned internal actions never
become display entries, even if a previous session expanded their group.
The React editor indexes owner-to-row relationships once per timeline.
These runtime rows never enter saved rotation steps,
cooldown waits, attachment anchors, or fight-start selection.

Before publishing a baseline, `compactInnerWayResults.ts` combines single-action
group damage rows only when their skill, exact timestamp, damage context, resolved
unit damage, and outcome metadata agree. Damage and hit weights and resolved
channel totals are summed. No timestamp buckets or probability pruning are used.
This runs after triggers, outcome effects, attribution, and metrics have resolved;
it cannot combine threshold/expiration branches before their different T6 behavior.
The worker cache retains the original timeline. Only publications that merge
at least two hits carry
`compactedInnerWayResults`; a comparison using one after a cache miss rebuilds
the event timeline rather than replaying merged hits. Editor merging treats
calculated group-owned rows as authoritative so structural rows cannot restore
discarded contributions or replace summed weights. This reduces result/display
work, not the cost of constructing the original probability event timeline.

### Stat priority and combat feedback

Each worker prepares the ordered hit IDs and timeline dependency checks once
per immutable baseline for stat comparisons. A stat change that normally needs
live combat can reuse an ordered hit sequence when every event that feeds
back into later combat receives the same inputs. The worker baseline records
hit identity, positive damage, healing per recipient, recovery and outcome
rates. Scored hits use their existing action breakdowns. Only earlier hits
need extra records. The comparison resolves hits again with the changed stats, including
hits before the scoring anchor. The first mismatch discards the tentative
sequence and runs the complete combat calculation.

For linked outcome machines the baseline also records the conditional Affinity
probabilities queried for each hit. Replay checks each queried state because
equal average rates can hide different branch transitions. If the only target
HP read is a direct Affinity requirement on Concentration, replay tracks
target HP from the new damage and checks that the bonus remains identical
at each hit. A changed bonus or branch probability requires a full rebuild.

Prepull damage is absent from the resolved sequence. The battle boundary can
differ from the scoring anchor. For Concentration comparisons with no other
self HP requirements, incoming damage, healing actions or explicit HP changes,
replay can track the player's HP too. It recalculates damage and leech at
the current HP, caps recovery at maximum HP, then applies the recorded
fractional cost after verifying the linked buff probabilities. Other cases
still require identical recovery or a live rebuild.

Merged timelines, changed Endurance capacity, automatic Qi, explicit HP,
other target HP reads, damage listeners, accumulator snapshots and replay
actions retain the existing calculation paths. The
decision uses combat inputs and observed events, independent of preset names.

## Server selection

The header selects Global or CN before the character. A switch reloads the document to initialize registries and stores together. The tab selection in session storage takes precedence over the device default in local storage. Both use `wwm-server-v1`. Dedicated workers inherit the server through their worker name.

Global retains its existing browser keys, Drive filename and preview menu. CN prefixes physical workspace keys with `wwm-cn/` and uses `where-builds-meet-cn-backup.json`. Logical backup keys stay portable. Language and display sizing are shared. CN starts at BT26 and offers BT26–27, both using tier 120. Its independently editable presets live in `data/cn/build` and `data/cn/rotation` and reuse the original IDs for path defaults and translations. Both servers migrate saved Deluge Max Hawkwing selections to Max Cloudshear and Min Ivorybloom selections to Max Ivorybloom. The Full Max Ivorybloom graduation build follows the six Fully Relayed presets.

CN Strength's Pure Full Min and Pure Fully Relayed Min use Envigorated Warrior and Echoes of Oblivion for the one-minute infinite Vitality rotation. Saved CN selections of Pure Fully Relayed Min EW now open Pure Fully Relayed Min. Global keeps the separate EW preset.

Path definitions can specify `cnDefaultBuild` for a CN default. Saved build selections take precedence. CN Bolt defaults to fully relayed Frostgleam with Lucid Judicature. Both Frostgleam presets and Full Hawkwing use Affinity at BT26 and ZhaoShuang at BT27. Fully relayed Hawkwing keeps Affinity at both breakthroughs.

The CN combat registry applies `data/cn/combat` over shared definitions before character composition. The folder uses the same record shapes as previews. Initialize new CN changes there independently of the selectable Global preview. See the CN data sources in [skill data](skill-data.md#cn-server-data).

## Data previews

A preview is a named set of alternate game records the user can select, letting a
build be measured against a different tuning of the same skills rather than only
against the tuning that ships in `data/`. `data/preview/<id>/` mirrors the folders
under `data/`, and `data/preview/previews.json` lists which previews exist and the
name each is offered under.

`gameData/previews.ts` owns the resolution. `combatDefinitionsFor` returns the
shipped data for no selection, and otherwise lays the preview over it, caching one
result per id. Merge depth follows how each registry is keyed:

| Registry               | Key                 | What a preview supplies                |
| ---------------------- | ------------------- | -------------------------------------- |
| Skills                 | Skill category      | Whole records within that category     |
| Buffs, debuffs, DOTs   | Record id           | The whole record                       |
| Inner Ways             | Definition and tier | Individual tiers within a definition   |
| Martial arts           | Weapon id           | The whole definition                   |
| Weapon sets            | Set id              | Whole set, including every piece count |
| System resource events | `resourceEvents`    | Complete list of recovery rules        |
| Rotation presets       | Preset id           | Whole rotation, or null to hide it     |

A preview supplies a version of a record rather than a delta, so a previewed
record reads exactly as it would in `data/` and an omitted field is genuinely
absent rather than inherited. A preview cannot introduce an Inner Way the shipped
data does not define, which keeps the selectors enumerating the same names.

The weapon-set records live in `gear-set/weapon.json`. The active calculation and its setup and Inner Way comparisons resolve the same preview. `system/resourceEvents.json` replaces resource events for the editor, worker and graduation presets. Rules with a `targetType` filter run only for the resolved target category, so attacking and stationary dummies share a rule. A resource rule can register a setup trigger with its own cooldown. Its blockedBy field suppresses the resource grant while the named self buff is active. Resource-only periodic effects that restart on refresh use the same single pending tick schedule as DOTs, avoiding a full hour of queued events for training recovery. Preview-only triggered skills use `hideFromRotationEditor` to stay out of the cast picker.

A shared Spring Might definition enables the optional `springMight` global debuff. Only effect rules marked `shared` enter its external fallback. Current ignores this setting. The local version temporarily replaces the fallback through the normal tracked-effect lifecycle.

Records resolve in one order: shipped data, then the preview, then the user's own
Skill Editor overrides. The preview therefore sets the baseline a user edits
against, and an explicit user override still wins over it.

Rotation overlays use `data/preview/<id>/rotation/<group>.json`, mapping preset
IDs to whole rotations or null. CN 2026-12-11 imports Bolt, Splendor, both Umbra presets, both Ascent presets, both Might presets and all five one-minute Strength presets directly from CN so the preview shares their casts and fixed BT26 Qi events. Global Current retains its own rotations. The preset IDs stay stable for saved selections. Overrides apply only to bundled default entries;
custom rotations retain their saved content. The rotation store derives the
visible preset list for its selected preview, rebuilding the shipped defaults
when returning to Current. Its existing serializer persists only custom entries,
so preview presets never become saved custom data. Selection falls back to a
visible compatible preset without overwriting the saved Current selection.
The editor and shared active result resolve the same preview record. Preset
editors remount when their preview changes; custom editor drafts stay mounted.
Rotation records enter the existing calculation and fingerprint pipeline after
resolution; no second damage pipeline or persisted preview-specific list exists.

The resolved set is passed to the calculation bundle, the graduation bundles, and
the Skill Editor rather than being read from module state, so every consumer sees
the same records. Because the resolved records are part of the worker bundle and of
the graduation and editor fingerprints, changing the selection invalidates cached
results rather than reusing a baseline calculated under another preview.

## Browser persistence

All user settings and editable records use `localStorage`, so they persist across
reloads, tabs, and browser sessions. `getPersistentItem()` migrates a value from
the former same-named `sessionStorage` key when no durable value exists, then
removes the session copy. Existing durable data takes precedence over a stale
session copy. App startup eagerly applies this migration to every remaining
application-owned session key before React state is initialized; unrelated
same-origin session keys are left untouched.

| State                                           | Storage                                          |
| ----------------------------------------------- | ------------------------------------------------ |
| Character stat overrides                        | `localStorage`, `wwm-stat-overrides-v1`          |
| Explicitly selected locale                      | `localStorage`, `wwm-locale`                     |
| Custom character profiles                       | `localStorage`, `wwm-character-profiles-v1`      |
| Build list, shared gear, and per-build loadouts | `localStorage`, `wwm-build-list-v1`              |
| Active build IDs by combat path                 | `localStorage`, `wwm-active-build-by-path-v1`    |
| Skill editor overrides                          | `localStorage`, `wwm-skill-editor-session-v1`    |
| Selected data preview                           | `localStorage`, `wwm-preview-selection-v1`       |
| Combat path                                     | `localStorage`, `wwm-path-session-v1`            |
| Dev layout preview                              | `localStorage`, `wwm-layout-preview-session-v1`  |
| Attunement overrides                            | `localStorage`, `wwm-attunement-overrides-v1`    |
| Weapons and default ping                        | `localStorage`, `wwm-settings-session-v1`        |
| Build setup overrides                           | `localStorage`, `wwm-build-setup-overrides-v1`   |
| Food (per character)                            | `localStorage`, `wwm-food-session-v1`            |
| Endurance food (per character)                  | `localStorage`, `wwm-endurance-food-session-v1`  |
| Divinecraft (per character)                     | `localStorage`, `wwm-divinecraft-session-v1`     |
| Script (per character)                          | `localStorage`, `wwm-script-session-v1`          |
| Global buff/debuff controls                     | `localStorage`, `wwm-global-debuffs-session-v1`  |
| Rotation list                                   | `localStorage`, `wwm-rotation-list-session-v1`   |
| Active rotation IDs by combat path              | `localStorage`, `wwm-active-rotation-by-path-v1` |
| Custom simulation percentiles                   | `localStorage`, `wwm-simulation-percentiles-v1`  |

Setup-selection keys are character-scoped like the other workspace keys:
non-default characters store them under `wwm-character/<id>/...`, while the
default character keeps the plain keys. Once the initial roster is resolved,
each existing character inherits any missing selections from the former global
keys. If there is no default character, the migration removes the plain keys
after copying them. A device-local marker (`wwm-character-setup-migrated-v1`)
prevents later characters from inheriting these selections. The former global active-build
and active-rotation IDs migrate into the current combat path when that path
has no saved selection in the new per-path maps.
A stored `empty` selection is discarded on read, from both the per-path maps and
the former global keys. `empty` is the placeholder preset that paths without
real builds or rotations point at, so a stored `empty` records that the path was
opened before it had presets rather than a deliberate pick. Discarding it lets a
path that ships its first build or rotation resolve its configured default even
while it is still work in progress, instead of pinning earlier visitors to the
placeholder. Loaders validate enough shape to fall back to defaults and include migrations
for older percentage, penetration, attunement, rotation, per-build inventory,
single-inventory gear, and session-wide build setup formats. Non-zero values from the former raw character and attunement
storage keys migrate to overrides, preserving existing manual inputs. Calculated
metrics and timelines are not persisted. Bundled default builds and rotations
are reconstructed from repository data and omitted from browser persistence;
formerly edited default rotations migrate to custom copies. A malformed custom
rotation is skipped independently so it cannot discard other saved rotations,
and initial load never replaces unreadable storage with an empty list.
Legacy consecutive Drunken Poet 1-through-5 steps migrate to the conditional
five-hit composite, including remapping fight-start and attached-action anchors
to the composite's flattened action indexes.
Standalone Inner Way, legacy gear-set, bow/ring, and arsenal selections migrate
only when the unified build-setup override has never been saved. Once that
override exists—even as an empty object—the active build supplies every
non-overridden setup default and legacy keys are ignored.

Superseded browser formats are read through the typed adapters in
`src/application/persistence/legacy/`. Each adapter owns its historical key and
schema and returns a typed value for the current loader; current loaders retain
domain normalization and migration policy. Legacy payloads are never passed
through a current-format schema, so format-specific migrations remain
independent and regression-tested.

Build export produces a versioned JSON snapshot of shared gear and custom build
loadouts, including each build's Inner Ways, weapon and armor sets, bow/ring set, and arsenal.
Import validates that snapshot and appends it to the current state,
remapping colliding gear and build IDs without replacing existing data or
duplicating bundled default presets.
A share link carries the same snapshot for one build and only the gear that build equips,
deflated into the URL fragment so it never reaches the host and stays short enough to paste.
Opening one offers an import confirmation, including after fragment navigation in an open tab.
Accepting runs the same merge path, switches the workspace to the build's martial arts when
needed, and clears the fragment after a successful import. If the required path is unavailable
without Dev mode, the import writes nothing and keeps the fragment for a retry after Dev mode
is enabled. Dismissal clears the fragment so a reload does not ask again.
The official-dashboard import is a separate boundary adapter: a user-installed
bookmarklet copies role gear JSON from the authenticated official origin, then
`officialGearImport.ts` maps official slots and stat IDs into a normal build
snapshot. That snapshot enters the same validator and collision-safe merge path
as a file import. The large official ID table is loaded only when the user
submits the modal, keeping it out of the initial application chunk.

The UID import requests a Global character snapshot from a third-party
service. The browser validates the response against the requested UID and
loads the gear adapter on a successful lookup. Its result uses the shared
build review and import merge. For a busy response, the lookup observes
`Retry-After` when available, with fallback waits when the browser cannot read
the header.

A public UID lookup goes directly to review. Only a 401 prompts verification.
An unknown UID, blocked search, and hidden equipment share the same prompt.
The private challenge stays in the dialog until the user confirms saving the
displayed code and submits. A profile mismatch allows retry with the same
challenge. Each replacement code requires fresh confirmation. Only a response
with a new grant confirms verification. The browser stores grants per UID
when storage is available.

Official affix mappings also include relay-only records from the normal layer-zero
`local/datamine/wwm-affixes.json` catalog for tiers 91, 96, and 100. Item roll pools
omit zero-weight relay affixes, so they are not a complete source for import IDs.
These IDs use the existing gear eligibility and relay detection mechanisms.
Tier-100 armor base signatures distinguish Gold and Purple without relying on
an explicit dashboard rarity field.

Rotation export similarly produces a versioned JSON snapshot of custom rotation
records. Rotation import validates skill and event step shapes, appends custom
rotations with collision-safe IDs, preserves the active rotation, and skips
bundled default rotations. Older rotations with absolute manual-event timestamps
are migrated to fight-relative timestamps using their stored start anchor.
Legacy fixed-time Move and Exhausted events are then attached to the nearest
skill start, direct action, or directly declared triggered-skill action and moved
immediately before that target skill. Legacy Exhausted `before` attachments are
migrated to post-action `after` attachments. Legacy attached Take Damage records
without an explicit battle-start reference are converted to fixed time; modern
battle-start records preserve explicit attachments when the editor reattaches them.

Character Profile export produces a versioned JSON snapshot containing only
custom profiles. Each profile contains character and attunement override maps,
Inner Ways, and final weapon-set/armor-set/bow-ring/arsenal selections. Food, Divinecraft,
and Script controls remain per-character session state, and global buff/debuff
controls remain session-wide; none are stored in character profiles.
The implicit `Calculated` profile is reconstructed in the UI and is never
persisted or exported. Import validates stat keys and setup shapes, discards
unknown or non-finite override values, appends valid profiles, and remaps
colliding IDs without changing the currently applied profile.

`data/default-setup.json` supplies first-load Inner Ways, food, and Divinecraft
plus fallback build setup values for older build records. Bundled builds define Inner Ways and setup choices
in their own path-grouped `data/build/**/*.json` records. Each path declares one
`buildGroup`, one explicit `status`, and `defaultBuild` and `defaultRotation`
preset IDs in `data/path.json`. Paths without presets explicitly reference the
development-only empty build and rotation. A compatible persisted selection
takes precedence; otherwise changing or loading a path selects its declared
default before considering other eligible presets. The preset-validation gate
requires every available path to declare existing, non-test defaults belonging
to that path before a production build can complete. Default-build visibility
follows the folder mapping rather than being inferred from the preset's
martial-art pair.

## Character stat pipeline

The authoritative stage contract is [Stat snapshot pipeline](stat-pipeline.md).
`calculateStatsWithEffects()` builds the raw and character-sheet snapshots;
calculation adds global, skill, and current combat contributions:

```text
base inputs / solved override offsets
  -> rawStats (rawStat contributions, including flat martial-art attributes)
  -> stats (raw-sourced talents, effective-only food inputs, effective/final fields)
  -> buffedStats (global buffs/debuffs)
  -> skillStats (skill-tag contributions)
  -> actionStats (current combat contributions)
```

Equipped gear contributes one data-derived `rawStat` effect to this same pipeline.
Affix definitions marked `aggregation: max` contribute only their highest
equipped value per stat key. Weapon Arts use this rule; different families
remain separate. Their priority rows carry a zero-Art reference sheet and
a one-roll target through the same worker calculation. Each row uses its
own reference DPS/HPS for the gain, while the displayed rotation baseline
remains the equipped build. Ordinary stat priorities retain marginal-addition
semantics, and comparison progress counts both Art scenarios when required.
Direct Critical Rate adds to Effective Critical without a separate upper cap.
The complete snapshot retains the ordinary input so subsequent changes can
reapply effective bonuses and the zero floor. Final hit probabilities still
respect Affinity priority and Precision.
With no overrides, the simulation base is the empty character and all displayed
stats come from the innate character system, character talents, gear, Inner
Ways, martial-art talents, arsenal, bow/ring set, weapon and armor sets, food, and
Divinecraft.

`data/system.json` keeps innate `baseStats`, ordered `enhancementStats`,
Solo-Level-keyed cumulative `talentStatsBySoloLevel`, regional
Oddity totals under region-keyed `oddityStats` separate. Its `baseAttributes` field stores a
nested source-attribute to target-stat multiplier map. The shared
`baseAttributeEffects.ts` adapter converts that map to ordinary formula effects.
Each Oddity region stores one summed raw-stat effect. An optional `minBreakthrough`
gates the entire region. Qingzhou applies from breakthrough 18 and Jiangnan
through node 716 from breakthrough 19. Regions without a gate always apply.
Store effective rewards in progression order. Earlier regions already supply
the shared Oddity limits of +40 Endurance and +60 Vitality, so Jiangnan nodes
705 and 710 each grant 300 HP instead. These replacements bring the four
ordinary 300 HP rewards to 1,800 HP total.

Attribute conversions are regular formula effects in the
shared pipeline, so Power, Agility, Momentum, Body, and Defense gained from any
source use the same conversion rules.
`data/breakthrough.json` groups the selected enemy profile and its
`levelBonusStats` under the breakthrough number. Changing breakthrough therefore
updates enemy inputs and replaces the level-derived Precision and five base
attributes through the same shared effect pipeline. Breakthrough 19 is selected
on every page load. The selector offers Breakthroughs 19–25 for the current page
session. Breakthrough is omitted from browser storage and character profiles.
Each breakthrough declares its own `soloLevel` for Inner Way stat tables.
`innerWayDefinitionForSoloLevel` resolves those tables to numeric raw-stat
effects before character-sheet and worker calculation. Breakthroughs 17 and 19
select Solo Levels 17 and 19. The live rotation rule memo depends on Solo Level,
so switching breakthrough replaces the Inner Way bonuses and invalidates the
normal calculation inputs. These levels are independent of martial-art rank.
Each breakthrough also declares `martialArtTalentRank`: breakthrough 17 uses
rank 13 and breakthrough 19 uses rank 15. The shared `martialArtEffectsForRank` selector reads the
two-dimensional `talent[rank]` array for each distinct equipped martial art and
passes its effects into the existing setup pipeline. Ranks 0–12 are empty;
ranks 13 and 14 contain complete datamined talent selections and supported effects. Empty or absent ranks grant no
talents. Rank selection reads the breakthrough field directly rather than
deriving a rank from enemy level or the datamine's world-level unlock requirements.
Character talents resolve the exact Solo Level entry through
`systemStatEffectsForProgression`; missing totals throw rather than borrowing another
level. Each entry is a complete cumulative raw-stat effect, applied once in the
shared character-sheet and worker setup pipeline. The level-18 total uses the
grey variant progression; the normal variant export stops at level 17.
Changing rank therefore changes the setup effects used to build stats, worker
inputs, and calculation fingerprints; timeline-affecting talents are selected
before constructing a new baseline.
The hidden base stat `heavensWillRegen` is also resolved through this pipeline.
It is passed into the timeline as the per-second regeneration rate for the
numeric `HeavensWill` resource rather than exposed as an editable combat stat.
The resource's universal initial value of two and maximum of four are stored in
`system.json` and passed through `TimelineBuildInput.initialResources` and
`TimelineBuildInput.resourceMaximums`. Passive regeneration starts at the
resolved fight-start anchor, so prepull time does not generate Heaven's Will;
passive regeneration and explicit resource actions share the same cap.
Innate Max HP is stored directly in `baseStats`; its `101929` value excludes the
`25980` HP from four Tier 96 Purple armor pieces that was present in the observed
`127909` value. Armor base HP remains a separate equipped-gear contribution,
while talent, Oddity, Body, and Defense HP retain their individual sources.

Editing a Main-tab field creates a final-value override. The field is marked as
modified and gains an individual reset control. Gear-set, bow/ring, and arsenal
changes similarly override the active build's selections. Inner Way selections
use the same build baseline and resettable override behavior. Reset clears all
character, attunement, and build-setup overrides. `calculateStatsWithOverrides()` repeatedly runs the
shared pipeline and solves the simulation base offset required to produce every
overridden final value. This means later baseline input changes cannot move an
override, while overridden source stats still feed formula-derived stats.

The complete character-sheet `stats` is sent to the worker alongside `rawStats`
and solved base offsets. Each complete snapshot retains `effectiveStatBonuses` as
additive derivation inputs, separate from ordinary fields. Food changes effective
attack without changing ordinary or displayed editable attack. Each stage resolves
all effective entries before adding their totals and normalizing ranges/rates.
Comparison variants copy that sheet and apply changed ordinary and effective
contribution deltas separately, then recompute effective fields. They do not reconstruct
the baseline sheet from unconditional effects. Modified stats therefore remain
responsive in delta calculations.

The compact Character Profile selector treats `Calculated` as an immutable
reset profile. Loading it clears character, attunement, and build-setup
overrides, thereby restoring the active build's setup. It does not change Food,
Divinecraft, global buff/debuff controls, or Script controls. A custom profile stores
the user's current final-value character and attunement overrides plus the final
weapon-set, armor-set, bow/ring, arsenal, and Inner Way selections. Loading
one replaces that complete state. Profiles can be created, renamed, duplicated,
deleted, exported, and imported through the management dialog. While a custom
profile is selected, every subsequent profile-owned Main-tab change is written directly back
to that profile. Changes to independent session controls do not affect profile
matching. Changes made while `Calculated` is selected instead move the
selector to `Unsaved changes`; the restored Reset button loads `Calculated`
again without opening the selector.

Gear attunements are the calculated attunement baseline and remain keyed by
definition ID. Damage resolution maps weapon definitions to penetration and
maps tag-matching armor definitions to the standalone `attunementDMGBonus`
multiplier. Every Armor-tagged definition shares the `attunement.armor` maximum
roll from the active level in `data/stat.json`; weapon attunements retain definition-ID
priority values. Armor definitions also carry the owning martial-art tag from
`data/martial-art/*.json`. The UI requires both the current path tag (when one
exists) and at least one selected martial-art tag; Mixed skips only the path
check. Shared Weapon-tagged penetration fields remain available for every
weapon. Hidden values and overrides remain intact in the calculation, and
attunement priority variants use the same visible-field filter.
An attunement override replaces its final displayed baseline value, but priority
variants still add their tested amount to that value.

Gear-set definitions carry both path and martial-art eligibility `tags`. Main,
Build, and setup-effect resolution require every selected martial-art tag plus
the current non-Mixed path tag. Hidden stored tiers are retained so switching
back restores the prior selection.

`effectiveStats.ts` owns minimum/maximum normalization, Void/Formless folding,
Judgement Resistance, effective-rate caps, and final outcome rates. Damage code
receives the already-derived character object and only recalculates it when an
action has temporary `stat` or `effectiveStat` effects.

## Combat timeline

`buildRotationTimeline()` implements the [incremental event-loop design](rotation-event-loop.md):
ordered input, sorted timed input, an expanded-event priority queue, and resolved
timeline output. It expands one ordered item at a time, never future casts.
Alongside buffs, debuffs, distance, and current HP, it tracks a map of named
numeric resources. Resource actions update that map in event order, and each
action snapshot carries the resource values used by action and setup-effect
requirements. Optional resource-regeneration rates accrue from elapsed timeline
time before each ordered event is processed.
System-defined resource-event rules are evaluated by the same ordered queue.
Setup and Inner Way resource-cost candidates are normalized and filtered once
per timeline build. Each spend still checks the requested resource and evaluates
requirements against live combat state. Active buff cost rules remain dynamic,
and candidates retain their original accumulation order.
They cover universal gains such as Vitality from attacks and actual Max-HP
loss, while ordinary skill actions handle explicit costs and gains.
Actions may wrap their requirement operands with `resolveAt: "skillStart"`.
The timeline evaluates and stores that boolean when the owning skill component
begins, then uses the stored result when the action executes. This keeps delayed
resource consumption and similar mechanics bound to their release-start state.
It produces four row kinds:

- `rotation`: an explicit skill or manual event
- `trigger`: a skill inserted by a trigger action
- `dot`: generated DOT actions
- `periodic`: generated non-DOT buff or debuff actions

Each accepted base cast or explicit Delay schedules a next-item marker at its
resolved completion time. Cast-time changes update that marker and current-cast
actions; future ordered rows do not yet exist. A trigger with `queueTime`
reserves its input at the earlier marker and can extend the owning row's
completion through the queued skill's delayed start and returned actions. A
Delay consumes its configured duration without producing actions or effects and
extends combat when it is the last item. Move rows run before a
following skill's cast start, direct action, or triggered-skill action. Exhausted
rows run after their attached direct or triggered action. Both are rescheduled
with that target. Take Damage and other timed manual-event `startTime`
values are offsets from the selected fight-start anchor and consume no cast time.
The builder records fight start when the selected event is reached, then activates
the fight-relative encounter schedule. Internal timestamps never shift for display;
the UI subtracts the published `battleStartTime`. There is no convergence pass.
The event queue is a stable priority queue ordered by timestamp and then by a
lexicographic causal order. Ordinary insertions and removals update its binary
heap directly. Cast-time changes can mutate several queued timestamps at once;
those mutations mark the queue dirty and rebuild the heap once before the next
event is removed. An insertion sequence preserves the previous stable order
when both ordering keys are equal.
Fixed-time and Move events have priority over skills, triggers, and DOTs at the
same timestamp, while Exhausted attachments sort immediately after their target
action. Within
each row, cast start still precedes its zero-time actions. This lets casts,
actions, triggers, DOTs, and other periodic effects interleave while preserving
causal order.
Timestamps within `0.0001s` are treated as equal so rounded rotation data and floating-point arithmetic
cannot place a displayed equal-time skill ahead of its event.

Inner Way triggers can retain a rolling hit window and an independent proc
cooldown within each timeline build. Window state is bounded by the configured
hit count and updated on eligible damage events, including during cooldown.
Probability-weighted expected damage is excluded from these windows; ordinary
DPS evaluation is unchanged. This uses the existing trigger action executor and
charge-reset wakeup path, with no additional scheduled polling events.

The timeline owns mutable simulation state while it is being built:

- active player buffs
- active target debuffs
- current target distance, initially 1m
- optional rotation flag `distanceEvaluation`, enabled on presets and off when absent. Disabling it bypasses range misses while retaining movement, distance bonuses, and ordinary cast and interrupt rules.
- absolute self HP initialized from calculated Max HP, plus its derived ratio
- stacks, maximum stacks, and expirations
- per-definition duration refresh behavior for stacked effects
- skill, action, and effect cooldowns
- action-time state snapshots

Cast-scoped Endurance and buff-owned `resourceRates` share continuous resource
integration. Buff rates can override passive regeneration and add consumption
while other skills are casting. Live state requirements are re-evaluated at
events and relevant target/self expiry boundaries. All resources in a single
interval use the same pre-interval state. Integration and depletion prediction
apply cast windows first and then active buff rates in their original order.
The last regeneration override wins and all consumption rates add together.
A resource-depletion clock
event runs authored `onDepleted` effect actions at the exact zero crossing;
ordinary consume actions remove the mode and cancel its remaining periodic
events. Refund actions retain their authored delay and original cast source.
No separate projectile-based drain loop is used. Variant calculations with
these definitions rebuild their timeline so changing resources or state cannot
reuse stale depletion times.

The editor and calculator share the timeline's skill-cooldown state. An
unavailable explicit cast waits for its ready time, and a live cooldown reset can
wake it earlier. Before-cast attachments resolve only once the cast is ready.
Elapsed waits appear as protected automatic Delay rows in the shared timeline,
with no authored step index. Their durations reflect early cooldown resets and
the combat cutoff. They describe time already spent waiting and never enter
the event queue or authored rotation steps.
Legacy generated waits are removed on load/import with start indexes remapped.
Unavailable triggered skills are rejected
because they do not consume rotation time.

One skill-cooldown state map, keyed by skill or shared group, stores either a
shared usage window or sorted independent charge recovery timestamps. Explicit
casts, triggered casts, and component cooldown recording use the same tracker.
The ordinary cooldown-ready requirement reads the tracker's next availability,
so a skill with any charge remaining is ready. Partial `clearCD` actions restore
the requested number of uses and preserve other pending recoveries; full resets
clear the state. Restores use the existing waiting-cast rescheduling mechanism,
and an independent cast's cooldown modifier affects only its newly spent charge.

Setup `skillStart` triggers reuse the action trigger executor once per accepted
cast, before its timed actions, without inserting a visible action. Their
per-setup cooldown state is shared across matching skills. A `skillStart` trigger
matches the started skill's own definition tags, never the merged tag set, so a
raised skill that inherited its parent's tags cannot satisfy the parent's own
start-of-cast effects. Buff duration setup
rules resolve in both ordinary and trigger-driven applications. Triggered skill
rows carry the originating cast's `buffSourceSkillTags` separately from damage
ownership and damage tags, allowing duration bonuses to follow nested triggers
even when a triggered skill changes its damage group. These rules execute within
the shared worker timeline; comparisons that change them require a rebuilt
timeline rather than reusing baseline effect snapshots.

The existing `castEnd` event also dispatches data-driven `skillEnd` triggers for
setup effects, Inner Ways, and tracked buffs through the ordinary action
executor. Seasonal Edge's specialized callback keeps its original priority.
The shared dispatch follows the ending cast's same-time actions and precedes
the next ordered cast, so a completion-granted buff does not boost its own
final hit. It uses live state and the completing skill's own tags. Composite
and queued-cast timing adjustments move the same completion event; no separate
completion clock or displayed action is introduced.

Direct incoming damage reductions reuse setup/innerway requirements and tracked
self-effect definitions in the timeline. They read pre-hit HP and stacks before
defensive resolution and take-damage triggers. Light and Shadow Alike is enabled
for Deluge and uses the existing segmented damage/healing values and opposing
tracked stacks; it changes HP and combat events, so its variants rebuild the
timeline through `altersTimeline`.

Triggered attacks use explicit authored tags. Scarlet Spin and Dreamwrought Bubbles
raise separate Resonance definitions, with `MartialArt` and `Heavy`/`Charged`
respectively. Both retain `Umbrella` and `ReturningUmbrella` bonuses and share the
Resonance breakdown category. Start-of-cast triggers
use the same event tags as other setup triggers; Resonance never carries the
Perfect Catch identity. Explicit threshold `triggerTags` remain supported.

Main-tab global-effect controls seed permanent tracked player buffs or target
debuffs into this initial state at their configured stack count. They therefore
use ordinary effect-definition and requirement resolution, appear in timeline
state, and share the same unique tracked entry with any matching application
from the rotation. Floating Grace seeds Deluge through `initialBuffs`, optionally with ally Cloudshear. Saved Mixed selections normalize to None. Reapplication cannot
expire or duplicate a permanent seeded effect. Wings support likewise seeds a
permanent selection marker: other paths receive weighted attack and Cloudshear
bonuses; Wings instead changes local Radiant Drum duration through existing
effect-definition modifiers. The selection is persisted with the other global
controls and comparison variants rebuild their timelines.
Effect definitions with `global: true` instead enter through setup effects.
`global: { equippedMartialArt: "infernalTwinblades" }` includes a rule only
when that martial art is equipped in either slot, before sending setup effects
to the worker. Its inner requirements still determine which attacks benefit.
They are evaluated at each damage action without creating a visible or expiring
tracked buff and are omitted from manual Buff choices.

At cast start, modifiers are selected, stack-scaled modifier values are resolved
from that pre-action state, and cast/action times are adjusted. Resolved
cast-wide effects remain fixed even if an action in the cast later consumes the
source stacks. A segmented timing modifier resolves `actionTime` separately for
the original cast time and each original action time, allowing data-defined
timing bands without skill-specific code. Casts record their start distance, and each action records its
own distance snapshot. `skillMovement.ts` interpolates the current component's
signed path and finds swept contact before scheduling actions. For sampled
weapon bounds it checks relative motion at the union of pose and path
times, splitting discontinuous phases before interpolation. A fixed
attack can retain the separation at `hitboxAt` for every contact check
while action states continue to report the player's current distance.
A launched projectile uses this origin for its entire flight. Impact
and linked grants can occur after the next cast starts. A target selection
with multiple samples reuses the action requirement cache to retain
eligibility until the later damage request, independently for each route.
The timeline checks range before issuing a hit-dependent combo grant.
A completed out-of-range attack can issue a miss follow-up at cast end.
Contact can replace the remaining path with a local impact track. Teleports start
discontinuous phases at a saved cast offset or a tracked effect's distance.
Walking may occupy a defined interval between forced phases. Both swept
and instantaneous checks expand the attack bounds by the selected target's
optional `hitboxRadius` from `data/boss.json` unless the action selects
only the target center (`targetCenterOnly`). The event loop
samples absolute separation before dispatch. Each selected component or
authored Delay bounds walking to its active duration. For a cast,
`skillWalkWindow` resolves the executing action and phase against WDM
movement evidence, then clips the window to the selected timing. The
timeline exposes `row.walkSpeed` in m/s for the first eligible window,
including manual Delays. Each later component resolves its own speed.
The editor uses that result to show the cast's
starting distance above its Move to or Stand Still control. The timeline
supplies any inherited destination so an unedited step reflects the ongoing
walk. Timeline checkpoints preserve the active path and walking
goal. A manual Move replaces both. At each action, expired effects are pruned, requirements
are checked, and the state
snapshot is recorded before the action mutates state. Damage-triggered setup and
Inner Way rules then run, followed by the action's trigger, periodic-effect
application, consume, extend, or cooldown behavior. Tracked effects with a
top-level `action` array enqueue those actions after each accepted application
or reapplication. Rejected applications, including effect-cooldown and
`reapply: false` cases, do not enqueue effect actions. Tracked effects with a
`periodic` definition schedule their nested actions in the same global queue.
Refreshing can either preserve or restart the cadence according to
`resetOnRefresh`; consuming the final stack cancels pending periodic rows. DOTs
use this shared scheduler and differ only in row classification, damage rules,
and source-cast presentation.

The simulator has a 6,000-event safety limit to prevent accidental infinite
trigger chains. Exceeding it raises an error rather than publishing a truncated
timeline with a misleading duration. This accommodates Wind's complete authored
sequence with Hellfire ticks and automatic Enhanced Rodent Rampage attacks.

Setup and Inner Way triggers are indexed by event name once for each timeline
pass. A damage, healing, or incoming-damage action evaluates only the rules for
that event while retaining their original data order. A practice target queues
its next generated hits dynamically and needs no preliminary duration pass.
Fight-start detection activates its dependent clocks in the same traversal.

### Input latency (ping)

An attack response may supply `successRecovery` as a number or dynamic switch.
When success resolves while its source cast still owns the next ordered event,
the timeline replaces that cast's end with success time plus the selected
recovery and reschedules its pending continuation and cast-end callbacks. This
can shorten or extend recovery; it neither changes the captured defensive
window nor reopens an already-finished/canceled cast. The grounded Dual Blades
dodge uses this mechanism for its 0.1s reaction. No next-skill lookahead is used.

Settings persists a non-negative finite ping in milliseconds in the existing
user-settings record, defaulting to 40 ms for new and legacy settings. Rotations
may store an optional ping override. An absent override inherits Settings;
zero explicitly disables latency. Rotation save, duplication, export, and import
preserve overrides, and invalid overrides are discarded without replacing the
rotation.

The application resolves inherited ping into each immutable worker rotation
before fingerprinting. Active calculations, editor previews, comparison timelines,
graduation runs, and Monte Carlo snapshots therefore use the same latency.
The low-level timeline accepts explicit milliseconds; omitted ping there is zero
for callers without application settings. DPS regression fixtures explicitly
record their configured ping.

After an ordered skill becomes cooldown-ready, its start is scheduled at ready
time plus ping / 1000, including the first skill. Attached events follow the
delayed start/actions. Cast modifiers do not scale latency. Timed events and
resource regeneration continue during the gap, and Battle End can prevent the
cast from starting. Cooldown Delay rows report only cooldown waiting; latency
is an additional gap.

All Mystic skills and their components, both castable Deflect variants, and
Scarlet Spin ignore input latency through the existing `ignorePing` flag.
Scarlet Spin queued stages do not request trigger latency. Other ordered inputs
retain their configured ping.

A selected sub-action dispatches with its own skill definition's latency. Its
primary/fallback choice is locked at dispatch; cast-start values and modifiers
resolve when it starts after the latency gap. Skipped components consume no ping.
Composite row duration includes component gaps and pushes later components and
ordered skills accordingly. Triggered skills, DOTs, periodic actions, and explicit
Delay events do not pay input latency.

Hit-based `leech` is resolved in the shared damage-entry resolver and returned
through `selfRecovery` to the chronological timeline. Ordinary setup, skill,
Inner Way, and tracked effects use the same path as Concentration's conditional
recovery. Expected branches weight damage and recovery together; sampled runs
use their rolled damage. HP is clamped before the following action resolves.
Leech-bearing calculation inputs require live comparison resolution because
changing attack damage can change subsequent HP conditions. The skill check follows timeline rows and their resolved modifiers so unused catalog skills preserve comparison reuse.

## Damage calculation

`calculateDamageBreakdown()` is a pure per-action calculation. Its input contains
the action, resolved character, attunement, enemy, equipped weapons, skill tags,
active effects, and a DOT flag. It returns expected Physical, Bellstrike,
Stonesplit, Silkbind, and Bamboocut damage plus outcome rates.

The function computes abrasion, normal, critical, and affinity variants, then
rate-weights each component. See `damage-formula.md` for the exact formula and
bonus categories. Common global HP bonuses multiply every damage component,
while channel-specific global bonuses such as Qi Imbalance's Bellstrike bonus
are applied only to that returned component.

`calculateSimulatedDamageBreakdown()` uses the same internal formula with its
attack-roll mode set to `simulate`. It selects one outcome and samples the
normal/critical attack ranges instead of rate-weighting expected variants.

`calculateHealingBreakdown()` is the parallel pure action calculator for
`type: "heal"`. It consumes the same resolved stats, tags, attunements, and
hit-time effects, but returns only Physical, Silkbind, and total healing.
Healing has Normal and Critical outcomes only. The worker aggregates healing
beside damage and publishes total healing, HPS, and independently sorted
healing breakdown rows through the same baseline result.

The timeline applies one per-recipient copy of resolved healing to absolute Self
HP before calculating overhealing. Simulations roll every recipient separately
rather than multiplying one shared outcome. Other recipients of a group heal are
assumed full and each contribute one-fifth of their own healing number to World
to Sword. Every recipient emits a separate accumulator event. A single-target
periodic heal assigned to a teammate
also assumes that teammate is full, but contributes its complete healing rather
than the group-heal one-fifth weight. Buff accumulators subscribe to named events.
Rodent's coordinated attacks instead use hidden stack buffs and the shared
`onMaxStack` trigger. Each Rampage buff declares a reactive `trigger` using the
setup-trigger action contract. Its `oncePerSkill` filter accepts the first damage
hit of each attack stage, including multi-action components, and excludes
probability-weighted expected proc rows. One stack is added for other martial
arts and two for Infernal/Mortal; two stacks consume the counter and launch Rodent.
Each counter's `parentEffect` binds its expiry and attribution to its Rampage
buff. Refresh preserves progress and follows the new expiry/source; removing or
replacing the parent clears progress. These counters do not require live damage
values and do not invoke the accumulator-based comparison rebuild guard.
World to Sword snapshots
its threshold from fully buffed Physical/Silkbind attack at its own cast event, accepts `overheal`, and
checks only on overheal or a Qi Blade's delayed `QiBladeCheck`. Expected and
simulation modes both reset the accumulator after a launch. Healing received
during the cooldown remains stored until the delayed check can launch the next
blade. The calculated timeline carries a
finite listener's remaining trigger count into the editor's tracked buff state,
independently of the buff's normal expiration time.

After an ordinary hit resolves, the centralized damage sequence emits a typed,
synchronous damage event containing its final damage, action-specific tags, and
the immutable combat-state snapshot for that action. Active Inner Way listeners
are data-defined and evaluated against this event. A successful listener may
spawn a parameterized `Replayed` skill; its delayed actions capture the source
hit's final damage as a number.

The average calculator and simulator capture damage within their own live
traversal. Replay actions therefore follow randomized source damage during
Monte Carlo runs while bypassing normal multipliers and outcomes. The shared replay resolver additionally applies the dedicated numeric replayDmgBonus from requirement-filtered hit-time effects; Wildstride is its sole authored source. Generated
replay rows participate in duration, target-HP progression, Battle End cutoff,
timeline display, and breakdown attribution. They do not emit damage events,
which makes the event graph acyclic.

## Calculation bundle and worker

The Rotation Editor currently composes a `RotationSimulationBundle`. It contains:

- the baseline `TimelineBuildInput`
- start anchor
- character stats, derived stats, attunement, enemy, and weapons
- one-stat-line variants
- attunement variants
- Inner Way removal variants
- arsenal, bow/ring, food, Divinecraft, weapon-set, and armor-set comparisons
- target-debuff comparisons
- equipped gear stats and attunements

Baseline bundles omit every comparison variant. Comparison bundles contain the
same baseline inputs plus all variants, but the worker consumes an already
cached baseline instead of rebuilding its timeline or recalculating its DPS.
The main thread does not run the rotation simulation.

`rotationWorkerTransport.ts` owns a small pool of persistent module workers. Its
queue policy is:

1. If idle, dispatch immediately.
2. If a job is running, retain pending requests in priority order.
3. A newer pending request with the same key replaces the stale request.
4. Active baseline work has highest refresh priority, followed by active
   comparisons and then inactive baselines.
5. Equal-priority work remains first-in, first-out.

Changing the active rotation's baseline, comparison, or graduation fingerprint
supersedes the calculation batch before requesting replacement work. Completed
store results remain cached; pending requests are removed and running workers
are terminated. Equivalent inputs and tab visibility changes keep the batch.

Switching path also supersedes the batch, which terminates the workers and rejects
their pending requests, so a comparison cannot resolve against a baseline from a
superseded state. Each slot keeps its own baseline cache, because a shared set
would let one slot's cached baseline answer another's comparison.

`rotationWorker.ts` has no React, browser-storage, or zustand dependency. It owns
a bounded in-memory baseline cache keyed by the bundle's fingerprint. A
comparison job reads that exact entry and posts only the completed metrics.

The Simulation tab receives an immutable baseline-only snapshot for the active
rotation. Starting a simulation creates a separate `simulationWorker.ts`
instance. The first worker prepares the baseline and uses the same live-event
decision as the sampler for every rotation, including custom rotations.
Reusable timelines stay on that worker. For live timelines it divides the
requested runs evenly across at most four workers, allowing ten runs per
worker and reserving one reported logical core for the page. There is always
at least one worker. Helpers receive the original bundle and the first worker's
calibrated Qi schedule, so they skip baseline preparation. They return unsorted
runs through message ports to the first worker, which merges them in batch
order and sorts by DPS once for the best, P99, P95, P90, P75 and median results.
The client aggregates progress increments. Cancel or failure terminates the entire task;
it cannot disturb the persistent deterministic worker or its queue. Simulation
results are UI-local and are not published as `RotationMetrics` or persisted.
Like the Rotation Editor, the Simulation subtree remains mounted while another
tab is visible, so an in-progress worker and its completed-result history
survive tab switches. New results are prepended and individual records can be
deleted without affecting the worker or other records. Each result retains the
calculation-context and rotation key, rotation and build names, run count, and
duration captured when that run started. Records matching the current
fingerprint are marked Current; other records remain visible and are marked
Outdated.
Users can add custom percentiles in `[0, 100)`, including decimal values, except
for the locked preset rows P99, P95, P90, P75, and P50/Median. The completed
worker result retains its DPS-sorted runs, so adding or removing a display row
updates every retained result immediately without changing fingerprint status.
Custom row choices persist in browser storage; simulation history itself
remains component memory and is not stored.
Healing simulations independently sample each recipient's Normal/Critical
outcome and independent uniform ±10% rolls on the mean Physical and Silkbind attacks. They publish HPS plus
recipient-weighted Normal and Critical healing percentages on the same
DPS-ranked run records. Damage outcomes publish shares of the run's total
damage, with replay damage credited to normal, so the four always total 100%.
Deterministic rotation results remain unchanged.

## Baseline and variant calculation

`calculateRotationBaseline()` performs work in this order:

1. Build the baseline timeline once.
2. Resolve the selected start anchor and duration through Battle End, or through
   the final action when no Battle End event exists.
3. Create baseline damage entries and one detailed breakdown per damage action
   at or after the anchor and no later than Battle End; keep excluded actions in
   the timeline display.
4. Calculate baseline total damage and DPS once.
5. Produce per-skill, per-cast, skill-category, and physical/attribute breakdowns.

Per-cast breakdown rows group repeated casts by skill. Damage from triggered
skills and owned DOT ticks is attributed to the explicit cast identified by
`sourceRowId`, then summed into its skill group. Inner Way-triggered skills carry
`triggerSource: "innerWay"` and receive their own grouped row instead; Morale
Chant is the current example. Each timed cast contributes damage divided by its
effective cast time. When the next explicit skill is Deflect, its effective cast
time is added to the preceding cast's time sample. Deflect and every other skill
with no attributed damage are omitted from this breakdown. The row shows the
arithmetic mean of the remaining cast DPS values, average damage per cast,
summed total damage, and average cast time. These damage values sit beneath a
shared Damage header. Each group also records the gross Vitality consumed by
its casts and divides attributed damage by that total. Deluge displays this
Per Vit value before DPS and sorts the rows by the inclusive Per Vit value;
zero-cost skills show no Per Vit value and follow Vitality-consuming skills.
Attributed buff-inclusive values are calculated for DPS, Per Vit, the per-cast
average, and total damage.
Zero-time-only damaging groups leave DPS undefined. Outside Deluge, rows sort
by average DPS descending.

Tracked effects retain the cast row that applied them. A skill with
`collectBoostDamage` passes that target effect ID and its cast row into buffs it
applies. When the named effect becomes active directly or through a later buff
application, each affected hit is recalculated with that effect removed. Only
the difference is attributed to the source cast; rotation total damage and the
damaged skill's own breakdown do not change. Flute names `Flute`, while Ghostly
Step names `MysteryDMGBoost`; the intermediate `Mystery` or `MysteryUmbra` buff
carries Ghostly Step's source until Perfect Dodge applies the named damage buff.
That application names its enabling self-buff using `boostDamageSource`; a
direct map lookup transfers ownership without depending on iteration order.
The two Ghostly Step variants consume each other's enabling buff before
applying their own.
Both skills therefore use the same tracked-effect and counterfactual path.
Their per-cast Damage and Average DPS cells show direct values followed by
parenthesized values that include the attributed buff damage; sorting uses the
inclusive DPS.

`calculateRotationComparisons()` then evaluates priority and setup variants
against the cached timeline, damage entries, duration, total damage, and
breakdown. `calculateRotationSimulation()` remains as a combined entry point for
focused probes and callers that need both phases at once.

Each baseline and event-changing variant has one live combat traversal. Shared
formulas resolve damage and healing inside the event executor, immediately update
HP and collectors, and dispatch listeners through the same queue. Final totals
consume retained results. Event-invariant variants reuse action snapshots and
evaluate their own formulas without replaying combat. Monte Carlo runs with
event feedback use the same live executor. For a reusable timeline, the simulation
prepares each stable damage formula once per batch and draws fresh outcomes and
attack rolls on every run. Invariant hits accumulate directly into the outcome
totals. Recording sources use combat-order indices, including pre-anchor rolls
before the scoring mask applies. Hawkwing hits with only stack and binary
concentration changes prepare a sampler per observed state. Other changing
contexts use the ordinary sampled formula. Healing, state-changing recordings, and
chance-driven timelines continue to resolve live.

Each worker keeps up to five private cast-boundary checkpoints for its latest
editor calculation. A full traversal saves boundaries roughly every fifth of
the rotation. A single skill hit-override change can resume before that cast
when the remaining steps and all calculation inputs still match. Drop later
checkpoints and save the edited boundary for a repeat adjustment. All other
edits rebuild the timeline. The editor still publishes a fresh result per revision.

The timeline snapshots its queue and mutable row indexes together to preserve
shared references. The resolver retains the prefix's resolved hits, trackers,
Qi crossings and effect-cache identities so equivalent effect sets keep their
original evaluation order. Include new state affecting future events in the
checkpoint or disable reuse until it can be restored.

The timeline and damage-entry builders each compile requirement arrays on
first use within a traversal. Predicates retain the rule structure and read
the current resources, cooldowns, tags and effects at evaluation time.
Cast-start conditions still read the stored start effects. The prepared effect
cache compiles numeric predicates from the full set of definitions, setup,
Inner Ways and modifiers. Narrowing that set to active names can merge cache
entries whose first hits encountered the same effects in different orders.

Editor and published baselines retain full history. Live comparisons and
simulation can request totals from the same executor, skipping display-only
coverage, attribution, damage groups and noncombat snapshots. DOT cleanup,
recording, accumulator and Vitality accounting still run. Seasonal Edge needs
action history for its window calculations, so it keeps full timeline snapshots.
`prepareSimulationBaseline` uses the same automatic Qi calibration and timing
as the published baseline without assembling the grouped display breakdown.

Outcome-triggered buff schedules are built with the baseline damage stream and
stored by damage-entry ID. A comparison variant that changes stats, setup
effects, Inner Way rules or conditions, or the timeline rebuilds the schedule.
This deliberately includes indirect Affinity changes such as Momentum formulas
instead of trying to infer dependencies from field names. Only variants that
cannot alter per-hit outcomes, such as current attunement-only variants, reuse
the baseline schedule. The baseline result also exposes the arithmetic mean
of Hawkwing's expected pre-hit stack values across ordinary damage actions for
the DPS summary. Delays, healing, and replay damage do not enter that display
average. Each ordinary damage action also exposes its expected pre-hit stack to
the timeline as a synthetic Hawkwing buff plate. Because that plate represents a
probability-weighted state rather than a concrete timed buff, it appears only
when the expected stack is above zero and its tooltip displays only the average
stack, without a remaining duration. Simulation runs do not use this probability
schedule and maintain their own sampled stack state.

Outcome mechanics are separated by responsibility. `hawkwing.ts` owns
Hawkwing's stack/expiry distribution and setup-effect parsing;
Hawkwing expected tracking retains active states in an expiry-sorted array and
inactive probability as a scalar. Expected stacks are cached between transitions;
reads remove expired prefixes instead of rebuilding the entire distribution.
Numeric stack/expiry keys consolidate identical branches during transitions,
and the merged result remains an array rather than a second rebuilt map.

`insightfulStrike.ts` owns Focus decay, Concentration conversion, and its Inner
Way trigger parsing. Its expected state includes Focus, the per-branch decay
deadline, and Concentration expiry. Inactive states use an array; active states
use a min-heap ordered by expiry and a cached total probability. Pre-hit reads
expire only the heap head, and Focus decay runs when the next hit splits states.
Tiny resulting branches merge into one weighted state per activity category,
without timing buckets. Exactly identical states consolidate using numeric
Focus, decay-deadline, and expiry keys; significant states retain their values.
`probabilityStateMerging.ts` owns the common 0.1 ms clock, `1e-5` threshold,
0.1-second timing buckets, and probability-weighted merging for expected state
models. Callers select grouping and timing restrictions. Insightful
Strike uses the same threshold and weighted arithmetic with unrestricted timing
within each activity category after splitting. Hawkwing,
resource cooldowns, DOT expiry/cadence states, and Seasonal Edge Yield histories
use the same helper. Periodic trackers merge rare states separately per stack without
timing buckets; stack counts stay fixed and source ownership is a weighted mixture. Fractional
debuff stacks resolve through neighboring authored stack-effect tables. There
is no separate Focus-decay-lifetime condition.
Expected and sampled trackers share the same decay and gain transitions. `outcomeTriggeredBuffs.ts` contains only the shared 0.1 ms
clock and schedule primitives. The rotation calculator coordinates the two
mechanics and adds their resolved pre-hit effects to the ordinary unconditional
damage-effect snapshot. This keeps the probability transitions reviewable
without placing game-specific state machines inside the damage formula.

Local Vite development builds wrap each deterministic worker request in a
calculation benchmark and emit a collapsed `[Damage benchmark]` console table.
The table separates top-level timeline construction, damage-pipeline, timing,
and metrics/breakdown costs. Its nested damage-event rows retain the complete
ordered traversal as a parent measurement and split out target-state
propagation, real damage resolution, listener cooldown and requirement checks,
replay construction, replay queue insertion, and post-hit target-HP updates.
The real-damage parent is further divided into per-hit stat resolution, effect
and attunement aggregation, outcome-rate conversion, damage-variant evaluation,
and final outcome weighting. Variant evaluation reports physical and attribute
channel math as nested children so repeated attribute-effect scans remain
visible without being double-counted in the formula remainder.
Stat resolution separately reports effect detection and shared stat-pipeline
execution. Effect aggregation reports damage-effect fields, resolved channel
snapshots, matching attunements, and shared multiplier construction.
Effect resolution follows `rawStats → stats → buffedStats → skillStats →
actionStats`, as specified in [Stat snapshot pipeline](stat-pipeline.md).
The worker receives the complete sheet; variants apply contribution deltas to
a copy. Selected global stat contributions form the next baseline. Skill-tag
rules are cached per signature. Only timeline-dependent buffs, debuffs,
resources, HP/Qi state, distance, and action modifiers require hit-time context.

Unconditional finite numeric fields from tracked buffs and debuffs are split
from their definitions and maintained as a timeline-state aggregate at effect
lifecycle transitions. Damage contexts carry the aggregate separately, while
conditional or dynamic rules remain in the regular effect list. This removes
stable tracked-effect field probes from each hit without tying the reusable
timeline to a particular character-stat baseline.
Definition modifiers are indexed by target at simulation startup. Targets with
only unconditional modifiers are merged in setup/Inner Way order once and reused
for both tracked contributions and effect application. Thus Samsara starts with
its selected Echoes bonus already included. Targets with conditional modifiers
retain their complete ordered modifier list and resolve it against live state;
fixed modifiers are not moved across conditional ones. Modifier contributions
remain owned by the tracked buff for expiry, removal, and damage attribution.
Trigger registration also prepares validated action arrays and outcome names,
and separates permanent and buff-owned trigger lists. Rules without triggers do
not enter dispatch. Cooldowns, hit windows, ownership, requirements, chances,
and probability-weighted action amounts remain live, with original action order.
All preparation is local to one simulation: a new run or setup variant prepares
from its own inputs, without a cross-run cache or mutation of catalog definitions.
The damage-field scan caches whether each immutable effect object has any
supported damage fields. Empty objects and trigger/resource-only effects skip
that scan; their other consumers still receive the original effects. Mixed
objects and dynamic damage values remain on the ordinary per-hit path, and
shared reduction groups retain first-seen order even when the first effect in
a group has no reduction. Each group contributes its strongest reduction per
field after the ordinary effects.
Lifecycle-only updates reuse the aggregate when the ordered effect keys,
recipients, and prepared contribution identities are unchanged. Names, stack
metadata, and the canonical requirement key are reused when their inputs are
unchanged as well. Expiry and source ownership still belong to the new immutable
snapshot. The scheduler caches the earliest expiry independently so that
intermediate snapshots can be pruned without building stack tables or sorting
effect keys. Damage resolution and scheduling both index modifiers by target,
keeping setup modifiers before Inner Way modifiers and evaluating conditional
requirements against live state.
Stack, membership, recipient, or contribution changes invalidate the corresponding
derived state; changed iteration order forces reaggregation to preserve exact sums.
Setup and Inner Way stat or damage fields with requirements limited to action
tags and the equipped martial-art pair are additionally cached per effective
action-tag signature while damage entries are built. Stat fields produce the
skill-static stat and derived-stat snapshot; numeric damage fields join the
aggregate. State-dependent rules and non-stat residual fields remain in the
per-hit list. Multi-action component tags therefore receive independent cache
entries instead of inheriting the displayed parent skill's tags.
Damage attunement matching uses a weak cache owned by the attunement input
object, with a JSON signature of the complete effective skill-tag list inside
each entry. It stores matching keys and static definitions in the input's
original key order, including zero-valued entries. Hits still read current
attunement values and perform each multiplication/addition in the original
order; totals are not cached. In particular, Formless Penetration accumulation
still starts from the hit's character-stat value. Input key sets are immutable
within worker snapshots; replacement inputs and changed tag signatures get
independent match lists. Weak ownership lets an input and its match lists be
garbage-collected together.
Derived remainder rows reconcile unclassified work without adding nested replay
measurements twice under their listener parent. Timeline queue ordering,
effect-trigger evaluation, and active-effect resolution retain their own call
counts. The collector is gated by `import.meta.env.DEV`; production workers
bypass collection and do not log benchmark output.
The development table reports skill-static cache misses separately, then splits
the remaining damage-effect aggregation into aggregate initialization, the
residual per-hit scan, and dynamic-value resolution nested within that scan.

Event-invariant stat and attunement variants reuse the baseline timeline and its
effect snapshots. A stat-only comparison on a profile target can replay hits
in combat order when no reachable definition reads target HP, automatic Qi is
off, and maximum Endurance stays unchanged. It evaluates each hit with the
variant stats and recalculates damage-only recording payouts from their sources.
This preserves live summation order and avoids rounding changes from applying
an aggregate damage delta. Explicit target HP still forces a rebuild.

When a damage listener triggers a replay, the payout retains the source action
ID. For eligible stat variants the resolver looks up the damage just calculated
for that source, including hits before the scoring window. Missing sources,
multiple sources or changed combat feedback (including a hit becoming zero)
force live resolution on this path. The ordinary stat resolver keeps no source
damage map.

During stat replay each hit can reuse the baseline Concentration probability
only after all preceding hits have preserved combat feedback. Pre-anchor hits
retain their own stacks. For mixed Concentration states the inactive and active
Affinity rates must both match because the weighted rate alone does not
determine the next Focus distribution. Missing probabilities or changed
transitions force live resolution.

Each worker keeps one ordered hit plan for stat-only comparisons on a
reusable baseline timeline. The first request prepares the sequence from
action snapshots. Later requests reuse it only when the recording-source
policy and resolved setup effects match, including talent formulas that
depend on raw stats. Each request supplies fresh skill stats and derived
stats and resolves outcomes, damage and recording totals in order. The plan
is local to that timeline and expires with it.

The store keys comparison results by variant. The transport instead identifies
their published baseline by the rotation fingerprint, separately from the
worker's full baseline. Each worker receives the published timeline once per
fingerprint while resident. Evicting a baseline from the worker's 64-entry
cache also removes its key from the corresponding transport slot.

Replacement timelines, setup effects, Inner Way rules or conditions, compacted
baselines, healing, damage listeners, and collectors that can change later events
still require live resolution. Wind's damage-only recording can reuse its
source hits for eligible stat comparisons.
See [the Wind performance audit](wind-innerway-performance.md) for measurements
and scope. Inner Way definitions also
declare `altersTimeline`; every current
Inner Way sets it to true, so removal variants conservatively rebuild the
timeline because triggers, cooldowns, durations, stacks, and cast times may
change. Setup candidates reuse
the baseline timeline when they only change stats. Weapon and armor set
definitions declare `altersTimeline`; a set comparison provides a replacement
timeline when any timeline-changing set has a different tier between the
current and replacement selections. This checks both the incoming set and sets
removed to satisfy the four-piece limit. Cleftpeak and Formbend currently opt
in. Rain Whisper also opts in because its Critical Healing bonuses can change
overhealing and healing-triggered events. Every
replacement timeline resolves its own start anchor and duration for DPS; only
timeline-reusing variants share the baseline duration.

Setup comparison bundles omit the currently selected arsenal, bow/ring set,
food, Divinecraft, global-effect state, and Bitter Seasons tier. The Main tab
already renders those choices as active, so calculating an identical baseline
variant would only produce a redundant zero-difference result. Weapon and armor
set comparison generation likewise omits the currently selected tier.

Each priority row stores absolute and percentage changes for both DPS and HPS.
The Stats Priority panel has a local Max / Relayed / Max + Relayed display mode,
defaulting to Max. Relayed rows linearly scale the cached Max roll, DPS/HPS delta,
and both percentage changes by the shared `relayedAffixMultiplier` (currently 0.94).
These are predictions, not recalculated variants; the mode is not part of
worker requests or calculation fingerprints. Combined mode ranks separate Max and
Relayed rows together, marking only Relayed affix names with the Build tab's up-arrow
icon rather than text labels. Attunement and Inner Way priorities are unchanged.
All priority rows sort by DPS change first and use HPS change as the tie-breaker.
Character-stat and attunement priorities use descending order. Inner Ways are
removed, so their rows use ascending order to show the largest lost DPS first,
then the largest lost HPS when DPS changes are equal.
Character and attunement priority variants are generated only for fields visible
under the current weapon/path selection. In particular, Art of Heng/Mo follows
the selected weapon families and non-Mixed attunement priority keeps the two
shared Weapon entries plus matching path-tagged armor entries.

## Result publication

Each public baseline result contains:

- `RotationMetrics`
- baseline timeline
- anchor time and duration
- per-action breakdown map containing damage and, for heal actions, healing

The centralized rotation breakdown also reports Buff Coverage and Debuff
Coverage for effect definitions marked `showCoverage`. Average stacks are
action-weighted: their denominator contains only resolved, non-replay damage and
healing actions with non-zero output. Delays, movement, resource changes,
applications, replay damage, and other actions that cannot be affected by
tracked effects do not affect that average. Debuffs marked both `showCoverage` and `shared: true`
also report Max Stack Coverage: the percentage of combat time at their maximum
stack count, including shared one-stack debuffs. The timeline integrates
maximum-stack intervals across applications, consumption, refreshes and expiry,
clipped to the fight window. Chance debuffs integrate the probability of being at
maximum stacks. Lower-stack uptime does not contribute. Non-shared debuffs such as
Soulbreak report average stacks only. The rotation editor preserves worker-computed
expected debuff stacks when merging calculated action states and displays them as
fractional-stack badges without a remaining-time countdown. Skill rows use the
earliest damage action state, matching expected buff badges. These are transient worker-result fields, not stored user data.

The Main-tab DPS panel derives Graduation Rate from the current DPS divided by
the highest DPS among the path's `graduated` build presets under the same
rotation, breakthrough, food, Divinecraft, Script, and global buff/debuff
state. Every configured preset is calculated through the ordinary deterministic
worker pipeline, and the maximum completed throughput becomes the denominator. A
fingerprint of that environment, the path, the graduate preset IDs, and active
skill overrides keys a bounded cache. A new environment schedules the required
calculations; build-only changes reuse the cached denominators. No Monte Carlo
simulation is involved.

A throughput reading is a request kind of its own, neither a baseline nor a
comparison. It runs the same calculation, because only a full run yields a damage
pipeline to measure, but it keeps nothing but the numbers it is weighed by: the
worker returns DPS, HPS and total damage and nothing else, so the megabytes of a
timeline are never copied back to the main thread for a figure that is only ever
compared. A graduated preset is read this way to be weighed against the best
graduated preset, a build against the active one, and a gear item against the item
the same slot already has equipped.

That last one measures a build whose loadout names a different item in one slot.
It is a full reading rather than a comparison variant because a swap re-resolves the
sheet, including the armour set tiers whose four points the swapped piece competes
for, and a variant that only patched the stats would be measuring a sheet the game
cannot produce. The swap is written the way equipping an item is written, so the
predicted difference is the difference clicking Equip reaches. That holds where the
build's `equipped` map names the gear it wears, which is every build a reader can
equip on; a preset's gear is the game's and is read from the preset rather than the
map, so a swap on one resolves to the reference's own sheet and would read `0` on every
card. The inventory is closed on those builds, which is what keeps that unreachable
rather than merely unlikely. Because a reading is
a whole rotation, the inventory asks only for the cards a reader can see: each card
observes itself against the viewport and reports when it is on screen, and the set of
on-screen candidates bounds what opening a slot costs. A candidate that scrolls away
stops being asked for but is not recalled if it is already running, because two cards
can resolve to the same measurement and cancelling on un-observe would tear down a
reading something else is waiting for. Readings are held in the dozens, which is enough to cover
a slot's candidates and the builds the list shows, and which the bound evicts in insertion order
once a reader has moved on.

Asking is the expensive half and the reader is what causes it, so the two are kept apart. Which
candidates a slot asks about changes on every scroll, but what any one of them measures to does
not, since a candidate's sheet is a function of the build, the slot, the item, the environment and
the rotation. Rebuilding a bundle is not free even where the reading is already held, because a
reading cannot be requested until its key exists and that key is the bundle's own fingerprint. So
the bundle behind each key is kept while the inputs it was resolved from are the same objects, and
a card arriving costs one bundle rather than one per card on screen. The swap a candidate is
measured as is kept the same way, since a swap rebuilt on every render would make every candidate
look new and no bundle would ever be reused. Both are keyed weakly, on the sheet and on the build
respectively, so what they hold is dropped with what it was resolved from rather than outliving it.
A different build, sheet, item list or rotation invalidates all of them, which is right: the
reference moved, so every candidate's number against it is stale.

A reading names the baseline whose key it shares, so it is routed to the worker
already holding that baseline and answered from it without running anything. That
is what makes reading the active build free: its baseline is already calculated
for the rotation editor, and the identical bundle produces the identical key. A
reading writes nothing back, so it never occupies a place in a baseline cache
either. `data/path.json` declares `defaultBuild` and a `graduated` preset array
separately so the build loaded by default does not have to be one of the builds
used as graduation denominators.

The Rotation Editor retains its complete last-built timeline, including generated
rows and calculated values, while a new draft is pending. `editorTimelinePreview.ts`
maps retained controls to the latest draft step identities; removed steps become
read-only until the replacement arrives. Repeated field edits preserve that identity.
Only the initial load uses authored placeholders. A status notice marks stale values.
Opening the editor or switching rotations starts the preview in the selection
effect. Main's worker baseline includes interrupt points and combo availability.
The editor joins a pending baseline or reads a ready one only when the complete
calculation fingerprint matches. A missing baseline or a result with merged hits
requires a separate editor request. Further edits to the same rotation wait 100 ms
to coalesce rapid changes. Cleanup ignores late results and cancels only the
editor's own request, leaving Main's baseline available to other consumers.
The existing deterministic worker calculates a complete
baseline directly from authored input. As each cast or component locks its
route and timing modifiers, the worker records elapsed interrupt times. The
selector reads those times by choice key. The simulation also records
invalid combo inputs on ordinary timelines. Only the editor requests
the full unavailable-skill list at each input. Combo warnings preserve
the authored rows and their damage for inspection.
The editor accepts results only for the same rotation ID, combat-context key, and draft object
revision. A new edit cancels that editor's queued or running structural request;
unrelated queued work remains scheduled. Saving and further edits do not wait for this request. Results never
replace draft steps or remap editing state. Unreached steps after Battle End remain
editable placeholders without expanded combat actions.
The worker retains up to eight complete preview baselines, keyed by the normalized bundle
fingerprint, for one-use reuse by the following baseline request without recalculation. Superseding
busy work still terminates the worker; an idle worker retains this cache.
Calculated state and action damage are overlaid only for a matching fingerprint;
the previous aggregate totals may remain visible while recalculation is pending.
Base skills have collapsible action groups. Except for data-defined Inner Way
damage groups, triggered skills and DOTs do not add skill rows; their damage actions inherit the originating base skill's expansion
state and contribute to its displayed damage total. A DOT application records
that source cast, and a later refresh or extension transfers all subsequent ticks
to the cast that performed it. Nested DOTs inherit the original base cast.
Fivefold Bleed and Morale Chant instead appear in top-level Inner Way groups;
expanding an attack never reveals their actions or includes them in its damage.
A multi-action skill likewise remains one base row. Its component actions are
flattened into that row, while each sequential component retains its own tags,
start-time modifier evaluation, and effective cast duration. Component damage
and triggers remain owned by the base row.
A displayed damage action without a breakdown was before the start anchor and
has an empty damage cell.
Every complete baseline input bundle, including stats, all setup selectors,
effective skill, buff, debuff, and DOT definitions, and rotation content,
receives a deterministic fingerprint. The editor keeps a
bounded in-memory baseline cache keyed by that fingerprint. Each comparison is
split into a single variant request and cached under the pair of the baseline
fingerprint and a fingerprint of that variant's category, group, and input.
The calculation worker prepares these fingerprints in dispatch order. The store
holds four key lists, identified by the baseline key and the remaining calculation
subject inputs. This avoids hashing repeated timeline definitions on the UI thread.
Only Character requests these lists, after publishing the baseline.
Rotation combat content includes its full ordered steps, events, attachments,
timings, and start anchor; the display-only rotation name is excluded so a
rename does not invalidate damage results.
Baseline and variant results enter these caches immediately when their worker
request completes, including partial batches that are later superseded.
Switching viewed or active rotations reuses matching entries immediately. A
cached baseline can seed a fresh worker when some variants are still missing.
These caches are intentionally not written to browser storage.

Only the active rotation publishes to the central module store. Its baseline is
published as soon as it completes, replacing DPS, total damage, breakdowns, and
the simulation bundle after gear or build edits on any tab. Comparison rows are
retained only for the same baseline fingerprint; a changed baseline clears them.
Comparison categories run only while Main is visible and replace their own rows
as they finish. Save and Make Active in the editor request a baseline without
comparison variants. Returning to Main resolves the current rotation's variants,
including an unsaved active draft, from cached results or new worker requests. The central
store publishes independent progress for baseline, stat priority, attunement
priority, weapon sets, armor sets, bow/ring, arsenal, global buffs/debuffs,
Inner Ways, Script, Divinecraft, and food. Superseded requests cannot update or
clear the status owned by newer work.

## Static data composition

Rotation and build presets are loaded eagerly from their data directories; the
remaining JSON is imported explicitly, so Vite includes it all in the generated
static assets. Rotation presets, build presets, and custom builds declare
`martialArts`; selectors show only records matching the current pair. Legacy
custom builds with `weapons` are migrated at the persistence/import boundary.
Presets with `test: true` remain bundled but are hidden until the persisted
header-level Dev toggle is enabled. The application currently recognizes:

- all editor categories registered in `src/application/gameData/skills.ts`, including the martial-art categories and the shared Mystic, General, Mechanism, Buff, Debuff, and DOT categories
- the martial-art definitions under `data/martial-art/`, spanning Heng Blade, Mo Blade, Sword, Spear, Umbrella, Fan, Rope Dart, Gauntlet, and Dual Blades weapon families
- the catalog Inner Ways under `data/innerway/`, including the Draught definitions with T2/T5 raw-stat effects; see the coverage notes in `skill-data.md`
- the available Divinecraft definitions under `data/divinecraft.json`, including a no-effect choice
- the Script definitions under `data/script.json`, including a no-effect choice
- Exhausted, Controlled, Shield Broken, Battle End, Move, Self HP, Take Damage, target HP, Qi, Buff, and Debuff manual events
- bundled Stonesplit Strength default rotations discovered from
  `data/rotation/**/*.json`
- eight gear slots, relayed status, one required base affix, up to four optional
  additional affixes, and an optional attunement
- innate character, talent, and base-attribute conversion stats

Effect definitions are merged into one ID map from buff, debuff, and DOT files.
IDs must therefore be globally unique or a later spread will replace an earlier
definition.

## Adding data

### Skill or triggered skill

Add the record to an imported `data/skill/*.json` map and reference its ID from
rotation or trigger actions. A new editor category also requires an import, a
`defaultSkillMaps` and `skillDataNamespaceByCategory` entry in
`src/application/gameData/skills.ts`, and a `selectableRotationSkillGroups`
entry in `src/application/characterComposition.ts` so it reaches the rotation
step picker.

### Buff, debuff, or DOT

Add the definition to the appropriate JSON file and register that file once in
`buffDefinitions`, `debuffDefinitions`, or `dotDefinitions` in
`src/application/gameData/skills.ts`. Both the combat worker’s `effectDefinitions`
and the Skills editor derive from those shared maps. The editor filters global
buffs from its Buff category; it does not maintain a second registration list.
Follow `skill-data.md` for stacking and duration semantics.

### Inner Way

Add its JSON file, import it into `innerWayDefinitions`, and provide cumulative
tier IDs from T0 through T6. Add the required top-level `altersTimeline`
boolean; current definitions conservatively use true, while a future false
value means its removal can reuse baseline event state. Set `passiveOnly: true`
when only passive stat tiers are modeled. Check for tier conditions in the shared
skill and system data before setting it. Fury Harvest's combat effects live there.
Paths in `data/path.json` can list
Inner Way IDs under `curatedInnerWays` or `experimentalInnerWays`. These lists
take precedence over the catalog's Passive only and Others groups. Selection
automatically activates all authored tiers through the selected tier.

Unconditional Inner Way rules may supply `effect.initialResourceBonus`, a map of
resource names to additive starting amounts. The shared event loop applies these
once before initializing its resource ledger and clamps them to the configured
resource caps. This is used by 浮梁一夜's opening 槍勢 bonus.

### Breakthrough

Add a complete breakthrough entry to `data/breakthrough.json`. Each entry combines
an `EnemyProfile`, a `levelBonusStats` effect, `soloLevel`, and `martialArtTalentRank`. The Main-tab selector reads the
entry keys, while its detail block above Inner Ways shows the level bonus and enemy
properties. Breakthrough is transient Main-tab state and is intentionally not
part of build data, character profiles, or browser storage.

Breakthrough 19 selects Solo Level 19, martial-art talent rank 15, and equipment
tier 100. Its progression and rank values come from the normal layer-zero Solo
Level and martial-art exports, with cumulative character talents from the grey
Solo Level 19 progression. The existing level-96 enemy convention is retained.
Equipment-derived set and bow/ring bonuses retain their tier-100 values;
Enhancement and character talent totals advance independently. The selector offers Solo Levels 19–25 and defaults to 19.
The BT17 profile supports historical calculations. Retired BT18 selections resolve to BT19.

Solo Levels 20/21 select equipment 105 and martial-art ranks 16/17;
22/23 select equipment 110 and ranks 18/19; 24/25 select equipment 115 and
ranks 20/21. Character talents, Enhancement, Arsenal, Inner Way T2, and set
bonuses resolve their own level tables through the existing stat pipeline.
New profiles explicitly retain the fixed level-96, 500-defense Dummy
(`enemyProfileSource: fixedDummy`), rather than inventing a missing CN
Solo-25 enemy profile. Their Judgement Resistance is progression-specific.
See [Solo Level 20–25 data](solo-progression.md) for provenance and selection rules.

### Gear definition

Add or update the slot definition, fixed base stats, allowed affixes, and
attunements in `data/gear.json`. See `gear-data.md` for the persisted item shape,
percentage conversion, and weapon-slot mapping.

### Weapon and armor sets

Add weapon-set definitions to `data/gear-set.json` and armor-set definitions to
`data/armor-set.json`, with a display `name`, path and martial-art curation
`tags`, required boolean `altersTimeline`, and tier `options`. Set
`altersTimeline` to true when changing that set can affect timing, triggers,
conditions, stacks, cooldowns, DOTs, or any other event-state behavior.
Matching tags put a set in Curated. List experimental path IDs in `experimentalPaths`. Other sets appear
in Others unless marked `passiveOnly: true` for an unimplemented four-piece
bonus. Tags never suppress equipped effects. Character compares only curated
four-piece replacements against the current setup, including when split.
Character and Build share a picker per family. Set edits update the sheet immediately.
Active rotation recalculation waits 100 ms after a set change before preparing
and fingerprinting bundles so rapid selections replace pending work. Only the piece buttons change a set. A four-piece choice replaces the whole
family. Adding a pair to a full set splits it. Adding a third pair displaces
the topmost selected row in dropdown order. Removing a pair leaves the other
pair unchanged.
An option may expose a string `condition`; the timeline adds selected
setup conditions to the same requirement context used by Inner Ways.

### Character system stats

Update `data/system.json`. Keep innate values under `baseStats`, every Enhancement bonus under its own ordered
`enhancementStats` entry, each supported Solo Level as one complete cumulative
`talentStatsBySoloLevel` raw-stat effect, and every regional Oddity reward
as one summed `oddityStats` entry keyed by region, with an optional
`minBreakthrough` gate. Express base-attribute relationships under
`baseAttributes` by nesting each target stat and its multiplier under the
source base attribute, for example `"power": { "minPhys": 0.22 }`.

### Weapon or primary path

Add the path metadata to `data/path.json`. Every path declares an explicit
`status` and `buildGroup`; the latter names its directory under `data/build/`.
A path can also declare a shared `tag`, the `arsenal` covering its attribute,
and a fixed `[left, right]`
`lockedWeapons` pair; paths without a weapon lock
allow either martial art in either slot. New weapons still require changes to
`WeaponId`, settings validation, martial-art imports, attunement matching, and
`mainAttributeForWeapons()` in `effectiveStats.ts`. Each martial-art JSON definition declares its
physical weapon family and a shared `tag`; Art-of field visibility is derived
from the weapon family, while attunement and set eligibility use the tag.
The `status` value is one of `available`, `preview`, `wip`, `devOnly`, or `plannerOnly`.
`available` and `preview` paths are enabled without the header-level Dev toggle.
Preview paths carry a Preview badge and contribute their weapons to production catalogs.
Wings and Splendor are available; Wings' remaining limitations are documented in
`wings-implementation-audit.md`. Jade is WIP and remains visible with a WIP badge.
Dev-only paths carry a Dev badge and support
unrestricted test combinations. Planner-only paths indicate that their
martial-art pair and build-planner surfaces are registered but their combat mechanics
are not implemented. Planner-only
paths remain visible, carry a Planner Only badge, and are disabled until Dev mode
is enabled. Bamboocut Draught currently uses this state. Umbra, Deluge, Kite,
Wind, and Dust are available with registered editor catalogs, Inner Way rules,
and default rotations. Umbra's missing timings and damage terms are documented
in `skill-data.md`; Deluge, Kite, Wind, and Dust use explicit unresolved timing
fallbacks. Available
paths contribute their fixed martial-art pairs and physical weapon
families to Settings and Build. Planner-only status does not imply
that all supporting data is absent: talents and attunements may already be
registered while combat skill definitions remain incomplete. See the martial-art
talent and attunement audit documents for their implementation status. Mixed is the final
selector option and is Dev-only.

Stored universal build and rotation records created before either planner-only
martial-art expansion contain one of the previous complete martial-art ID sets.
Shared weapon-ID normalization recognizes those exact legacy universes and
expands them to the current list, preserving those records as universal across
upgrades.

### Manual event

Add the event to the `RotationStep` union, `rotationEventDefinitions`, editor
options, transfer validation, and any special duration UI. `Exhausted`,
`Controlled`, `ShieldBroken`, `BattleEnd`, and `TakeDamage` use fight-relative timestamps.
Shield Broken consumes the shared player Shield and can use ordinary action
requirements for follow-up effects. Battle End has no actions; the calculator
treats its ordered timestamp as the damage and duration cutoff. Delay instead participates in sequential cast timing and has an editable
duration but no action. General event definitions are currently hard-coded rather than loaded
from data.

## Known architectural limitations

- `App.tsx` is now the composition shell. The calculation engine and the
  `buildPresetRotationBundle` service remain pure and worker-safe; the cohesive
  Rotation Editor owns the editor-specific state and timeline interactions.
- Skill Editor skill, buff, debuff, and DOT overrides are saved for the session
  and composed over the default combat maps used by the calculator and
  simulator. Buff/debuff effect arrays and cumulative stack tiers use the same
  structured rule controls as skill actions and modifiers, including
  requirements and object-valued effects. Effective definitions participate in
  calculation fingerprints, so saving or resetting an override cannot reuse a
  stale baseline or comparison result.
  The existing storage key now contains a `{ version: 4, overrides }` envelope. Older segment thresholds migrate from
  inclusive to exclusive bounds using the next representable number, preserving
  saved calculation behavior. Authored tables default to `LowerBoundInclusive` (exclusive upper bounds);
  `mode: "UpperBoundInclusive"` selects inclusive upper bounds explicitly.
  Overrides at version 3 or later preserve either mode without threshold migration.
  Legacy unwrapped overrides copy `phyCoef` into missing damage `attrCoef` or
  healing `silkbindCoef` fields on load. Versions 2 and 3 preserve intentionally omitted
  coefficients as zero, including physical-only damage actions.
- A selected data preview supplies alternate tuning layered under the Skill
  Editor's own overrides, so a version of the game that changed a handful of
  records can be measured without editing the shipped data. `data/preview/<id>/`
  mirrors the game-data folders; each file holds whole records, except an Inner Way
  file, which supplies individual tiers. `combatDefinitionsFor` resolves the
  selection once per id and is passed down to the calculator, the graduation
  bundles, and the Skill Editor, so a previewed record is what every one of them
  reads and the editor's Default control means "this preview's value."
  `data/preview/previews.json` lists the selectable previews; `Current` is the
  absence of a selection, and a stored id this build does not ship resolves to the
  shipped data rather than failing. The precedence is shipped data, then the
  preview, then the user's own overrides. The selection is part of the worker
  bundle, so switching previews cannot reuse a baseline calculated under another
  one. See [Data previews](#data-previews).
- Manual event definitions and supported weapons are hard-coded.
- Primary-attribute damage resolution supports the registered Stonesplit and
  Bamboocut martial arts, but Void/Formless Attack folding currently remains
  Stonesplit-only.
- DMG Bonus Category 2 is specified but not implemented.
- Release deployment runs deterministic DPS snapshot checks for every build paired with every
  non-empty rotation in its path at breakthrough 19, including WIP paths. Ordinary builds run preset, localization, behavioral-test, type, and
  production-bundle verification without the accepted-snapshot comparison.
  Any difference beyond 4 ULPs in DPS, total damage, or duration, in either direction, requires review
  before release; see [DPS snapshots](dps-snapshots.md). Focused probes cover individual mechanics.

### Rotation calculation as a pull

A rotation's result is a derivation, not a computation that has to be run in
order. Every part of it is a cache entry keyed by the fingerprint of the bundle
it came from, and every merge of those parts is a pure function of them, so
nothing needs to stay alive between the parts. `resolveComparisonMetrics`
expresses that: it asks the store for the baseline, then for each category's
variants, and folds the pure merges. A caller asks for the categories it
displays, the store answers the ones it already holds, and the rest are
dispatched.

The variants of a category are dispatched together and each is written into its
own slot rather than appended in the order the workers finish, because combining
a category sorts its rows and a sort only reproduces against a fixed input
order. The categories own disjoint metric fields, so they need no ordering
between them either, and one landing never disturbs another.

A rotation's result is therefore the same wherever it is read, and the
application resolves the baseline every surface shows on every build, gear,
rotation, or environment change. It resolves comparisons only while the Main
tab's priority panels are visible. Those panels used to
say the rotation editor had to be opened, which was true only while a sweep
inside the editor produced them.

That is also what makes the editor deferrable. It never resolves comparison
variants; it contributes a baseline and an
editor timeline for what is on screen, and a draft of its own when the active
rotation carries unsaved edits. It mounts on the first visit to its tab, after
which it stays mounted so its scroll offset survives.

The comparison variants are built from the calculation subject and the static
definitions, in `rotationComparisonBundle.ts`, so producing them needs no
component. The shared baseline and editor use the same bundle fingerprint, so
Main's comparisons reuse the baseline already measured for the editor. An editor
draft remains the active calculation subject when returning to Main or changing
gear; it is rebuilt against current equipment rather than blocking shared refreshes.

Editing any rotation calculates and caches only that rotation's baseline
timeline, expected damage, DPS, and action breakdowns. Making an inactive rotation
active reuses its valid baseline cache. Comparisons wait until Main is visible.

When character stats, attunements, Inner Ways, food, Divinecraft, build,
breakthrough, or settings change, the inputs are part of the bundle, so their
fingerprints change and the next pull finds nothing held. The category order is
`baseline`, `statPriority`, `attunementPriority`, `weaponSets`, `armorSets`,
`bowRingSet`, `arsenal`, `globalDebuffs`, `innerWays`, `script`, `divinecraft`,
`food`. The Rotation Editor keeps the last completed timeline for each rotation
during its replacement calculation so scroll position and focused controls
survive the refresh. Main never displays comparison rows from a different baseline.

Staleness is the store's problem, not the caller's. A request is keyed by what
it computes, so work overtaken by newer inputs resolves against inputs nothing
reads any more, and the puller discards a result whose own request is no longer
its current one. A matching baseline can serve a new editor selection. When a
draft needs its own timeline, each revision gets a unique request key so a
later edit cannot join an older calculation under the same rotation ID.

A category's status is reported as the fraction of its variants that have
settled, counting a dispatched variant as part-settled by the progress it
reports, so a category does not read as stalled while its first variants run. A
baseline reports no steps, so it is described as under way rather than as stalled
at zero percent. Progress is stored apart from metrics in `rotationStore`, and
each status component subscribes to its own category, so a progress report
rerenders that component rather than the application tree.

### What the calculation cache holds

The cache keeps a fixed number of finished results per kind, and the sizes differ by orders of
magnitude because the kinds differ in size and in how many a session actually has. Measured by
driving the application through a session, with the store's own instrumentation:

| state                            | baselines | readings | comparisons |
| -------------------------------- | --------- | -------- | ----------- |
| on load                          | 1         | 2        | 78          |
| editor opened                    | 1         | 2        | 78          |
| five rotations activated in turn | 5         | 10       | 390         |

A baseline is the expensive kind, because it carries a whole timeline, and also the most redundant:
the application resolves the active rotation and the editor resolves the one on screen, which are
the same rotation nearly always. Four are held, so flipping between rotations is free and a longer
tour costs one rotation run rather than the memory of dozens of timelines. Readings are asked for by
name to be weighed against something else and only their throughput is read, so they are cheap; a
couple exist at rest and a couple more arrive per rotation visited, which is why they are the kind
that is culled last and held longest. Comparisons are metrics only, one per variant, so the limit is
set in rotations' worth rather than in entries. An editor timeline is a preview of one revision
under a key per request, and holding one is never right: a timeline for an earlier revision is
worse than none, because the caller would accept it as current.

Note that two rotations differing only in name are one calculation, not two, because a bundle's
fingerprint deliberately excludes the display name.

### The two stores

`dpsStore` is a cache and is read non-reactively, through `getState()`. Its
entries are the output of dispatched work, so a component that subscribed to one
would rerender whenever a calculation it never asked for reported progress.
Nothing subscribes, and a selector on it returns nothing for that reason.

`rotationStore` is published state and is read with selectors. What it holds is
what the interface mirrors: a headline number, a rotation name, a progress bar,
the rotation list and the per-path selection. It owns the rotations themselves
and persists them, so writing a rotation and storing it are one act, and a
rotation is still resolvable when the editor is not mounted. It is a module
singleton, so its persisted state is read during the first render of the
application rather than when its module is imported, which a deferred editor
decides.

`overrideStore` holds the character sheet's stat and attunement overrides. An
absent key means the value is inherited from the game data, which is why
resetting one removes the key rather than storing a zero, and why the sheet can
mark a modified field by key presence alone. Its records are still written when
every key is gone, because their loaders fall back to the pre-override keys when
a record is missing: removing the record to mean "nothing overridden" would
resurrect the values an older session stored there.

## Development and deployment

Every production build embeds a unique version and emits the matching
`version.json`. Visible sessions check it once a minute and when focus,
visibility, or connectivity returns, using uncached requests. A non-blocking
notice asks users to save unfinished edits with the existing Save controls and
then reload. Reload is always explicit; it neither saves drafts nor clears
browser storage. A cache-busting navigation requests the current entry page.
Development-server sessions do not poll for releases.

`src/notices.ts` owns the shared, in-memory notice list. The header's `NoticeArea`
renders it as an absolutely positioned overlay to the left of Language on wide
screens, and below the controls on narrow screens or mobile. The controls provide
its positioning anchor; adding or dismissing notices never changes header or page
layout. It is a non-blocking panel with a viewport-bounded scroll limit and individual
dismiss buttons. Source IDs replace an earlier message from the same operation while
unrelated notices coexist. Update/module-load notices, profile and rotation
transfer results, build/dashboard/image import failures, save confirmations, and
calculation/simulation failures all publish through this store. Field validation and ongoing
progress remain next to their inputs. Notices survive tab changes but are not
persisted across page reloads. Dismissing an update does not cause every periodic
check to announce it again. Message keys are resolved at render time for update
notices; operation-specific error text is captured when the operation finishes.

The same notice handles Vite import failures without claiming every network
failure is a deployment. Boundaries around lazy Build and Simulation features
keep an import rejection from unmounting the app and its rotation editor.

The Pages workflow carries hashed `assets/` files forward for seven days after
they leave the current build. The deployed `asset-history.json` records current
assets with a null deadline and retired assets with an absolute expiry; later
deployments do not extend that expiry. Retention reads the live site's inventory
and files, so it does not depend on Actions artifact lifetime. The initial rollout
bootstraps from the last successful release's Pages artifact, before an inventory
exists. Missing required old files or inventory failures stop deployment rather
than silently dropping retained assets. Only assets are carried forward; HTML,
version metadata, and public locale files always come from the new build.
Expired assets are omitted at the next deployment. Tabs older than the retention
window may need the reload fallback. Already-open versions predating the notice
cannot display it until their first reload, though their retained chunks work.

```text
npm install
npm run dev
npm run verify
npm run build
npm run preview
```

`npm run verify` is the full local gate: formatting and lint checks followed by
`npm run build`. CI runs the fast checks separately, then runs the tests and
builds the production bundle in parallel after those checks. `npm run build` runs the i18n catalog check, ordinary tests,
TypeScript project compilation, and the Vite production build into `dist/`. The
release-only DPS guard is `npm run test:dps`. No API keys, database, server
process, or runtime configuration are required for GitHub Pages hosting.

### Preset DPS regression gate

The exported `buildPresetRotationBundle` in `src/application/graduation.ts` builds a selected preset
using the same setup, gear, stats, definitions, and timeline inputs as the
Graduation comparison. `buildGraduationBundleSet` resolves every preset in the
path's `graduated` array, and `selectHighestGraduationResult` chooses the
highest DPS throughput as the denominator. The headless DPS snapshot runner instead
supplies its default build ID and explicit environment settings. Both use the
centralized rotation calculator. The Pages
workflow runs `npm run test:dps` before deployment; ordinary build, test, and
watch commands exclude that release comparison.
See [DPS snapshots](dps-snapshots.md) for coverage and the review/update workflow.

### Chronological healing and cast snapshots

`createTimelineEntryBuilder` supplies the same action contexts to ordinary damage
reporting and the live healing traversal. A worker-local `TimelineActionResolverFactory`
creates one outcome resolver for the combat traversal. Accepted damage, healing,
and accumulator-application actions resolve in event order; healing immediately
restores self HP and feeds the existing accumulator, and generated Qi Blades re-enter
that same traversal. Final reporting aggregates those resolved actions, including
sampled outcomes. Replay damage resolves in the live traversal whenever
settlement can affect subsequent events.

Accumulator threshold coefficients live in buff data. WTS snapshots buffed Physical
and Silkbind attack at its own application, including current Hawkwing/Etherwrath
bonuses; the tracked buff retains `accumulatorThreshold` for that activation.
Each recast snapshots again. Expected Hawkwing stacks approximate the threshold;
sampled runs use actual stacks. Hawkwing now declares `altersTimeline` because its
attack bonus affects both healing and WTS conversion. No nearby damage/healing
entry is used as a substitute cast context.

Battle-start detection and pending silent charges never restart the traversal.
Sampled damage and proc draws interleave in live execution order.
The callback is never part of a serialized bundle. `npm run test:wts` verifies cast
ordering, buff changes, recasts, food, proc feedback, and periodic heals created after
Qi Blades, alongside the existing healing checks.

## Damage recording windows

Timed recording effects use the existing event queue and expiry scheduling.
Expiry and reapplication share one resolver; activation IDs reject stale expiry
events. A window accumulates final resolved damage in a running total and tracks
whether any hit matched, so zero-damage hits still settle while empty windows do
not. Settlement captures the total for the shared replay calculator; replay bonuses
still resolve at payout time. The baseline resolves settlements during combat so
they affect target HP before subsequent actions. Each recording retains its
matched source-action IDs in accumulation
order, and accepted action snapshots retain their combat execution order.
Event-invariant comparisons and simulations whose recording payout contains
only replay actions
reuse that timeline and recalculate each payout from their own resolved source
damage. A prepull cast can supply a recording only through hits that land once
combat starts. Simulations sample the complete resolved sequence in execution order to
preserve random draws, then count only the original scoring window. Chance
triggers and probabilistic hits keep live sampling. Healing, target-HP
feedback, state-changing payouts, and the other
comparison rebuild gates still require live traversal. Runtime recording IDs,
source-action IDs, execution order, and source totals are not persisted in user
rotations.

An accumulator alone does not require a comparison rebuild when the baseline has
no action of its input event type: overheal requires healing actions, and damage
requires damage actions. Unknown input events retain the rebuild gate. This checks
for potential input actions rather than a positive baseline total: a zero-valued
heal could become positive under another stat variant. Variants changing timeline,
setup rules, Inner Ways, or conditions continue rebuilding regardless of this
collector check.

### Attack-aligned casts

Successful Deflect uses the data-defined `attackResponse.endMargin: 0.1` margin.
The ordered scheduler waits so its cast ends 0.1 seconds after the next manual
or dummy attack, subject to previous cast completion and cooldown readiness.
When those constraints force a later start, its end can also be later.
Without a next attack before Battle End, it follows normal ordered timing.
The existing automatic Delay mechanism represents both cooldown and attack waits
as read-only timeline output, removed at storage/import boundaries. Deluge presets
use ordinary Deflect with explicit delays for the 40 ms dummy schedule.
When a cancel requires an immediate follow-up, the delay precedes the
interrupted skill. Only attacks inside the cast window grant a response.
Solo opens with Serene Breeze and Team with a grounded Jump Heavy.
Both use Cloudburst Healing to unlock Endless Cloud before the first
World to Sword. Jump Heavy cancels wait for grounded slot restoration.
All four presets use fixed Qi events calibrated with finite resources
and verify a response to each of the ten incoming attacks.

Composite release readiness holds a silent charge open while the live event loop
processes regeneration and pending events. It then finalizes the displayed charge
interval without replay; weapon switching occurs at the earliest possible start.
See `rotation-event-loop.md` for pending-charge execution and `skill-data.md`
for the Vile Condemned three/four-HW variants.

Attack responses share the timeline readiness queue with cooldown waits. Data-authored
response windows are independent of blocking cast duration; incoming hits dispatch
success effects through the existing triggered-skill executor at attack time.
See `doc/rotation-event-loop.md` for reservations, canceled-window overlap,
causal ordering, and preserved defensive weapon context.

Defense uses the shared response windows with success on every incoming hit.
Its optional rotation-step duration overrides base cast time only when the skill
declares `editableCastTime`; the worker resolves the hold and all success effects.
Defense omits automatic attack alignment, so its entered duration occupies the
ordered timeline from cast start. The editor reuses its duration control and does
not calculate defensive rewards or hold timing independently.

Stat-only comparisons that reuse a baseline timeline retain its resolved action
IDs. Conditional or cooldown-blocked actions remain absent; only a rebuilt
combat timeline can introduce a newly eligible action.

### Gear progression and preset inventories

Each breakthrough selects an explicit `gearTier`: 17 selects 96 and 18 selects 100. Gear comparison affix and attunement maxima resolve this tier; enemy level
does not select gear values. Each item retains its own persisted level (91, 96,
or 100), which selects its base stats, allowed affixes, and editor roll limits.
Changing breakthrough does not rewrite stored user equipment.

Bundled build presets declare complete inventories in `gearByTier`.
`buildPresetInventory` selects the current gear tier and rejects missing entries.
The optional preset map `bowRingSetByBreakthrough` uses breakthrough IDs as keys.
`resolvePresetSetup` falls back to `setup.bowRingSet` for unlisted breakthroughs.
All four CN Umbra presets use tier 120 gear with Affinity at BT26 and ZhaoShuang
(照霜) at BT27. The Build tab, character sheet and graduation calculation use
the same resolved setup. Duplicating or sharing a preset captures the selected
gear and bow/ring set. Editable copies keep those choices across breakthrough changes.

Tier-100 item bases, affix pools, and maxima come from the interpreted fields in
`local/datamine/wwm-items-tier-100.json`. Existing relay-only affix eligibility
and the 0.94 relayed-affix multiplier continue to apply. Presets retain their
existing affix selections and use the selected tier's maximum rolls.

All supported gear tiers use `allMysticDmgBoost`. Stored gear and character
overrides migrate the former split Mystic keys to All Mystic. A saved All
Mystic value takes precedence. When both legacy values are present, the
larger roll or override is retained. New gear drafts default to tier 100
independently of the selected breakthrough.

### Linked outcome-state effects

`outcomeMachine` in an Inner Way effect declares named stack/expiry cells,
optional periodic clocks, and ordered outcome/requirement-gated operations.
`read: "before"` tests the pre-contact state; other rules see preceding operations.
The shared timeline evaluates damage against the joint effect distribution,
then settles the contact using the centralized calculator's conditional outcome
rates. Emitted skills carry a token so their damage uses only the states that
actually emitted them, normalized once and weighted once. Simulated runs follow
their sampled outcomes. HP costs use the shared current-HP ledger.

This mechanism extends outcome-triggered effects for linked buff/proc chains;
numeric standalone stack buffs continue to use `outcomeStack`. It does not add
an alternate damage formula. Comparisons with a machine rebuild their timeline.
The machine advances ordinary expiries lazily at contacts and schedules only
periodic work. `periodic.expectedTickAlignment: "battle"` reuses
`nextBattlePeriodicTick` for a single per-cell clock at battle seconds 1, 2, etc.
Aligned expected cells carry no individual next-tick timestamp. Applications wait
for the next strictly later boundary; active mass alone emits one weighted row.
An application at a boundary cannot join that boundary's tick. Refreshes retain
the common clock, expiry remains application-relative, and sampled fights ignore
the alignment setting. Distinct cell/stack combinations and inactive probability
remain represented; low-probability inactive states are merged only with
compatible states, never promoted to guaranteed uptime.

Outcome rules may opt into `expectedRefresh: true`. An Affinity-gated refresh
then advances an already-active cell's expiry by `refresh.extend × P(Affinity)`
once per qualifying contact, clamped to `now + refresh.maximum`. That rule does
not split expected histories into extended/unextended branches. The probability
comes from the ordinary pre-hit conditional stat/damage pipeline. The rule must
require the cell to be active; it does not grant initial uptime. Sampled combat
ignores this setting and retains full extensions on actual Affinity outcomes.

`expectedStackPromotion` optionally bounds negligible initial stack tails. It
sums absolute probability across every eligible history at each integer stack
count, including zero for a missing cell. A total strictly below its configured
threshold advances to the next stack. Ascending evaluation combines that mass
with the next count before testing the next cutoff. Pending causal follow-ups
contribute to the total but wait until acknowledged before being promoted.
At the cell maximum, the configured `onMax` rule's existing operations perform
the conversion, including its probability-weighted HP cost. Promotion preserves
other cells and all probability mass; sampled fights do not promote stacks.
This is a user-selected expected-state approximation, separate from generic
tiny-history expiry merging.

Advancing unchanged state skips compaction. Rule requirements are evaluated once
per contact, and branches without an eligible Affinity transition do not split
or recalculate Affinity. Exact-cadence expected timelines retain their 20,000-event
bound; ordinary timelines keep 6,000.

Tiny states below the common 1e-5 threshold preserve probability, cell presence
and integer stacks. Compatible tiny states merge expiry times by probability
weight and periodic phases within the common 0.1-second bucket. A merged tiny
periodic clock rounds forward to the bucket boundary, preventing repeated
sub-bucket wakeups; high-probability clocks and sampled runs retain native times.
This is an expected-state approximation confined to tiny branches. The per-contact
effect lookup is cached by definition/stack; changing contact requirements gets
a fresh cache. Outcome rates are blended alongside damage when states change
rates; identical-rate distributions retain the original rates bit-for-bit.

Bolt's Dummy 1 Min benchmark (BT19, Fully Relayed, 40 ms ping, 8 November 2026)
measured 8.49 seconds before the shared clock and 1.58 seconds afterward. Peak
joint states fell from 639 to 221; compaction calls from 10,014 to 655, and
weighted Moon proc rows from 1,749 to 311. DPS changed from 66,928.65504641015
to 66,931.9255250396 (+0.0048865%) because the expected tick phase changes.
These are local development measurements, not a runtime guarantee or an accepted
DPS snapshot. Sampled native timing remains covered separately.

The subsequent expected-extension/phase-tail model on the same Bolt fixture
measured 1.10 seconds before and 0.45 seconds afterward (two warmed runs each).
Peak states fell from 221 to 71, with seven states at the end rather than 37.
DPS changed from 66,931.9255250396 to 66,931.92686069098 (+0.00133565138 DPS,
about +0.000002%). The global tiny-state cutoff remains 1e-5. These measurements
are not accepted DPS snapshots. These figures precede the later bracer
Affinity-to-Power swap and editor skill #21 Blue Special refresh.

## Loadout import review

Pasting a dashboard export or looking up a UID opens a separate build review
with an editable name and read-only gear and setup.
Confirmation trims the name and requires it to be non-empty. Destination options use the exported martial-art
pair and path availability, independently of Inner Ways. Unlocked paths accept
any pair; Mixed is available only in developer mode. No matching destination
blocks confirmation rather than falling back to the currently open path.

The shared `BuildOverview` renders both the build display and the read-only
review. Changing the destination updates the Inner Way grouping and preserves
the imported selections. The setup panels and equipped gear cards show the same
payload that confirmation stores. Activation switches to the selected
destination, including an explicitly selected Mixed path, and selects the new
build after the workspace transition.

### Inventory edits and calculation identity

Calculation consumers use `application/buildGearItems.ts` to select only the
items named by a build's equipped slots. The selection retains its array identity
while those item objects remain unchanged. Presets resolve their own gear and do
not depend on the shared inventory. Removing an unused item therefore keeps the
active sheet and surviving gear-comparison bundles cached. Inventory updates also
preserve build objects whose equipped assignments have not changed; deleting worn
gear still clears its assignments in every editable build and refreshes affected
calculations.

### Parameterized encounter buff

`BossGeneralDamageBoost` is a fixed-time or attached manual event with
`duration` and decimal-ratio `damageBonus`. The editor places both controls in
the Buff column. Its zero-cast-time apply action supplies per-activation
`appliedEffectRules` to the shared tracked-effect lifecycle. These rules replace
the static effect list for that activation and use the same prepared damage
aggregation and immutable hit snapshots as ordinary buffs. The one-stack shared
buff replaces its amount and refreshes its expiry on reapplication. Rotation
import and persistence retain both parameters.

Event arrow reattachment uses the edited fight-relative timestamp even when a
fixed event retains an older attachment. From a time between actions, up chooses
the nearest earlier action and down the nearest later action. Once attached,
the arrows retain ordinary neighboring-action and sibling ordering.
