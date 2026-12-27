# Where Builds Meet

**Live site: <https://greydust.github.io/where-builds-meet/>** — the deployed app, published from the `release` branch via [the Pages workflow](.github/workflows/deploy.yml).

Where Builds Meet is a browser-based build and rotation simulator for **Where Winds Meet**. It combines character stats, equipment, effects, and a timed combat rotation to calculate damage, DPS, and comparison metrics.

The goal of this website is to simulate **Where Winds Meet** rotations as accurately as possible. Even a 1% damage discrepancy will be carefully investigated, so please report any difference you find.

The app is built with React, TypeScript, and Vite. It is fully client-side: game data is bundled from JSON, user settings are stored in the browser, and simulations run in a Web Worker.

## Quick start

Requirements:

- Node.js `24+`
- npm

```bash
npm ci
npm run dev
```

Vite will print the local development URL, normally `http://localhost:5173`.

Google Drive backup is optional. See [Google Drive account setup](doc/google-drive-account.md) for OAuth configuration and sync behavior.

Other commands:

```bash
npm run format        # Format source, JSON data, and documentation
npm run format:check  # Check formatting without changing files
npm run verify        # Run the full local gate: format check, lint, tests, typecheck, and build
npm run build         # Run the i18n check, tests, typecheck, and production build in dist/
npm run preview       # Serve the production build locally
```

`npm run test` runs the automated behavioral tests. `npm run verify` is the canonical local gate. CI runs formatting, lint, typecheck, and localization checks in parallel, then runs the tests and the production bundle in parallel. `npm run build` creates the production bundle and includes the ordinary tests and typecheck, but not lint or the formatting check; simulation changes should also receive a focused calculation check.

In the Windows Codex sandbox, the Vitest config redirects temporary files to ignored `local/vitest-tmp/`. The sandbox Temp directory rejects the atomic cache renames Vitest uses, causing workers to report missing modules (`ENOENT`). Other environments keep their existing temporary directory.

## Project map

```text
data/                 Game definitions: skills, effects, gear, enemies, rotations
doc/                  Architecture, formula, and combat-data documentation
script/               Active utility scripts; historical one-offs live in script/archive/
src/App.tsx           Application composition shell and cross-feature state
src/application/      Cross-feature contracts, game data, persistence, and services
src/features/         Feature UI and feature-local behavior
src/schemas/          Runtime trust-boundary validation
src/calculations/     Stat resolution, timeline simulation, damage, and Web Worker
src/data/             UI-facing stat definitions
src/types.ts          Shared character and enemy types
```

At runtime, the app resolves character and setup data, builds an immutable calculation bundle, and sends it to a persistent Web Worker. The worker builds the combat timeline, calculates damage and variants, then publishes one centralized result used by the UI.

For more detail, start with the [documentation index](doc/README.md), then:

- [System architecture](doc/system-architecture.md)
- [Damage formula](doc/damage-formula.md)
- [Skill and combat-effect data](doc/skill-data.md)
- [Gear data and inventory](doc/gear-data.md)

## Contributing

Read [AGENTS.md](AGENTS.md) and the relevant technical documents before changing calculation or combat-data behavior. Keep game mechanics in JSON when the existing schema supports them, update affected documentation, and verify changes with:

```bash
npm run format
npm run verify
```

Simulation changes should also receive a focused calculation check.

Run `npm run validate:qi` when adding or editing preset rotations. It checks
uncommitted changes, including untracked presets, under `data/rotation/<group>/`.
Set `QI_BASE` to a commit to compare the working tree against that revision.
CI uses the pull request base or the previous main commit. Deleted presets
are ignored. Ordinary tests check the fixed events and Qi mechanics without
recalibrating unchanged presets against current character stats.

Release deployment runs `npm run test:dps`, which blocks any unreviewed DPS,
total damage, or duration change beyond 4 ULPs for any implemented path. Ordinary
builds and tests exclude this release guard. Review failures before updating
accepted baselines; see [DPS regression snapshots](doc/dps-snapshots.md) for
inputs and update commands.

### Contributing translations

Translations are maintained in [`locales/translations.csv`](locales/translations.csv). Edit only the column for the locale you are translating; keep the `key` and English source columns unchanged. A translation can be submitted partially—blank cells automatically fall back to English.

Do not edit the generated files under `public/locales/`. After updating the CSV, regenerate and verify them with:

```bash
npm run i18n:extract
npm run format
npm run verify
```

When adding an entirely new locale, also add its locale-code column and display-name entry. See [Localization](doc/localization.md) for key ownership, canonical game terms, WIP locale handling, and runtime fallback details.

## Deployment

GitHub Pages deploys through [the Pages workflow](.github/workflows/deploy.yml) when changes are pushed to the `release` branch. Merge the tested `main` branch into `release` to publish a new version.

## License

Copyright © 2026 greydust.

Except where otherwise noted, Where Builds Meet is free software licensed under the [GNU General Public License, version 3 or later](LICENSE). You may use, modify, and redistribute it under the terms of that license. Third-party material retains its respective rights and license terms.

The bundled Noto Sans font is licensed under the [SIL Open Font License 1.1](public/licenses/Noto-Sans-OFL.txt).

The bundled Tabler Icons React package is licensed under the [MIT License](public/licenses/Tabler-Icons-MIT.txt).

## Acknowledgements

- **yoka**, creator of the original spreadsheet that inspired this work
- The **Where Winds Math** site, for its work and contributions to the community
- **Mhysa**, for detailed Stonesplit Strength timing data and testing
- **Xia**, for Stonesplit Might skill data and mechanical explanations
- **Royal**, for help with the Stonesplit Might rotation
- **Yu Seol-ha**, for translating the Chinese spreadsheet and providing insights
- **Sasha**, for data mining and providing insights into system data
- **JubTse**, for help with the Wind rotation
- **Kale**, for help with the Dust rotation
- **kaezuma**, for help with the Splendor rotation
- **NiNi'Piggy**, for help with the Umbra rotation
- **ryvn**, for help with the Jade rotations
