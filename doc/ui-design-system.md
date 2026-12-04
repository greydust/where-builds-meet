# UI design system

Run `npm run dev` and open `/ui-preview.html` for an interactive preview of the shared components. The preview is a development entry point and the production app keeps its regular routes. Use Settings ? Appearance in the simulator to change the theme across the app and legal pages.

| Role                    | Dark      | Light     |
| ----------------------- | --------- | --------- |
| Canvas                  | `#101112` | `#F4EBDD` |
| Cards                   | `#1C1D20` | `#FFFFFF` |
| Headlines and body text | `#F2EEE7` | `#24262B` |
| Primary button fill     | `#D4AC73` | `#D4AC73` |
| Secondary button fill   | `#3B4454` | `#3B4454` |

The gold and slate values come from the supplied HEX labels. The canvas, card, and text colors are proposed design values. For accent text and focus, use `--primary` or `--secondary` from [tokens.css](../src/styles/tokens.css). Filled actions use the dedicated fill and contrast tokens.

**Original** restores the pre-redesign dark palette, radial canvas gradient, and gold control accents. It uses the current layout and removes the mountain banner. Select it in Appearance. The header shortcut cycles through Light and Dark.

## Where the patterns are used

| Area            | UI to review in both themes                                                                                                                               |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App shell       | Title, links, path and workspace navigation, character and language selects, account actions, footer, deployment notice                                   |
| Main            | Panels, stat fields and overrides, effects and equipment grids, tooltip, damage summary, comparison lists, calculation progress                           |
| Build           | Build list, gear cards and slots, item picker and filters, affix and stat tables, optimization, OCR, upload, import/export, share, empty and error states |
| DPS Breakdown   | Skill and cast tables, coverage, comparison values, totals, empty results and horizontal scrolling                                                        |
| Rotation Editor | Rotation picker, timeline and rows, step controls, drag and keyboard actions, selection, editing, import/export and confirmation                          |
| Simulation      | Count and percentile inputs, progress, cancellation and results, validation and errors                                                                    |
| Character       | Profile selector, roster, saved builds and rotations, empty lists, transfer and confirmation dialogs                                                      |
| Settings        | Appearance, account sync, Dev mode, weapon and preview selectors, layout and numeric preferences                                                          |
| Skill Editor    | Skill list and search, editor tabs, grouped requirements/effects, expanded rows, validation, reset and save                                               |
| Legal pages     | Headings, body copy, links, effective date and footer                                                                                                     |

## Reuse for the next feature

- Actions and navigation use [Button, ButtonGroup and Tab](../src/ui). Include default, hover, focus, pressed or selected, disabled, and loading states when applicable.
- Use native input semantics for text, search, radio, file and disclosure. Reuse [Select, NumberInput, Checkbox and Toggle](../src/ui) and the [form styles](../src/styles/components/forms.css). Keep labels, help and inline errors associated with their controls.
- Use [Panel, Chip, Tooltip, Dialog and CalculationStatus](../src/ui) for their respective roles. Reuse the app?s table and empty-state patterns for data views. Pair color with text or icons for meaning.
- For new overlays, alerts or deferred data views, model the real dismissed, loading, empty, error and success behavior. Use native dialog or disclosure where appropriate. Preserve keyboard activation, visible focus, and focus return. Review desktop and narrow widths, browser zoom, and both themes before adding a component variant.
