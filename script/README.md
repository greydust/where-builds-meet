# Scripts

Active scripts are grouped by purpose:

- `deploy/` retains previous deployment assets.
- `discord-bot/` runs the read-only Discord bot. See the [deployment and release guide](../doc/discord-bot.md).
- `i18n/` extracts and verifies translation catalogs.
- `import-skill-walking.mjs` imports [walking evidence](../doc/skill-data.md) from a WDM walking export.
- `logo/` builds and previews application icons.
- `probe/` contains benchmarks, not checks or release gates.

`archive/` contains one-off datamining and migration scripts retained for historical reference. They target former data paths and are not runnable against the current tree.
