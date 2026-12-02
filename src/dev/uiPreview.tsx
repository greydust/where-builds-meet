import { IconPlus } from "@tabler/icons-react"
import { useEffect, useState } from "react"
import { createRoot } from "react-dom/client"

import { appearanceModes, type Appearance } from "@/appearance"
import { Button } from "@/ui/Button"
import { ButtonGroup, ButtonGroupOption } from "@/ui/ButtonGroup"
import { CalculationStatus } from "@/ui/CalculationStatus"
import { Checkbox } from "@/ui/Checkbox"
import { Chip } from "@/ui/Chip"
import { Dialog } from "@/ui/Dialog"
import { NumberInput } from "@/ui/NumberInput"
import { Panel, PanelHeading } from "@/ui/Panel"
import { Select } from "@/ui/Select"
import { Tab } from "@/ui/Tab"
import { Toggle } from "@/ui/Toggle"
import { Tooltip } from "@/ui/Tooltip"

import "@fontsource-variable/noto-sans/wght.css"
import "@/styles/tokens.css"
import "@/styles/base.css"
import "@/styles/layout.css"
import "@/styles/components/forms.css"
import "@/styles/components/panels.css"
import "@/styles/components/dialogs.css"
import "./uiPreview.css"

function UiPreview() {
  const [appearance, setAppearance] = useState<Appearance>("system")
  const [selected, setSelected] = useState("Build")
  const [enabled, setEnabled] = useState(false)
  const [count, setCount] = useState<number | undefined>(100)
  const [dialog, setDialog] = useState(false)

  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
    if (meta) meta.content = appearance === "system" ? "light dark" : appearance
  }, [appearance])

  return (
    <main className="ui-preview">
      <header>
        <h1>Where Builds Meet UI preview</h1>
        <label className="editor-field" htmlFor="preview-appearance">
          <span>Appearance</span>
          <Select
            id="preview-appearance"
            value={appearance}
            onChange={event => {
              const value = event.currentTarget.value
              const mode = appearanceModes.find(option => option === value)
              if (mode) setAppearance(mode)
            }}
          >
            <option value="system">System default</option>
            <option value="light">Light</option>
            <option value="dark">Dark</option>
          </Select>
        </label>
      </header>

      <Panel>
        <PanelHeading>
          <h2>Actions</h2>
        </PanelHeading>
        <div className="ui-preview-actions">
          <Button variant="primary">Simulate</Button>
          <Button variant="secondary">Export</Button>
          <Button variant="danger">Delete</Button>
          <Button size="small">Reset</Button>
          <Button variant="secondary" iconOnly aria-label="Add build">
            <IconPlus aria-hidden="true" />
          </Button>
          <Button variant="primary" disabled>
            Unavailable
          </Button>
          <Tooltip content="Duplicate the selected rotation.">
            <Button>Duplicate</Button>
          </Tooltip>
        </div>
      </Panel>

      <Panel>
        <PanelHeading>
          <h2>Navigation and selection</h2>
        </PanelHeading>
        <nav className="main-tabs" aria-label="Example workspace">
          {["Build", "Rotation"].map(name => (
            <Tab
              key={name}
              active={selected === name}
              modified={name === "Rotation"}
              aria-pressed={selected === name}
              onClick={() => setSelected(name)}
            >
              {name}
            </Tab>
          ))}
        </nav>
        <ButtonGroup>
          <ButtonGroupOption label="Build" selected={selected === "Build"} onClick={() => setSelected("Build")}>
            Equipment
          </ButtonGroupOption>
          <ButtonGroupOption
            label="Rotation"
            selected={selected === "Rotation"}
            onClick={() => setSelected("Rotation")}
          >
            Timing
          </ButtonGroupOption>
        </ButtonGroup>
      </Panel>

      <Panel>
        <PanelHeading>
          <h2>Form controls</h2>
        </PanelHeading>
        <div className="ui-preview-fields">
          <label className="editor-field">
            <span>Build name</span>
            <input defaultValue="Mixed build" />
          </label>
          <label className="editor-field">
            <span>Search</span>
            <input type="search" placeholder="Find gear" />
          </label>
          <label className="editor-field" htmlFor="preview-count">
            <span>Simulation count</span>
            <NumberInput id="preview-count" value={count} min={1} step={1} onCommit={setCount} />
          </label>
          <label className="json-editor-field">
            <span>Notes</span>
            <textarea rows={2} placeholder="Add a note" />
          </label>
          <label className="editor-field">
            <span>Import file</span>
            <input type="file" accept=".json" />
          </label>
          <label className="editor-field">
            <span>Required name</span>
            <input required aria-invalid="true" aria-describedby="preview-field-error" />
            <span id="preview-field-error" className="editor-error">
              Enter a name.
            </span>
          </label>
        </div>
        <div className="ui-preview-actions">
          <label className="checkbox-field" htmlFor="preview-buffs">
            <Checkbox id="preview-buffs" defaultChecked /> Include buffs
          </label>
          <label className="settings-toggle" htmlFor="preview-dev-mode">
            <Toggle
              id="preview-dev-mode"
              checked={enabled}
              onChange={event => setEnabled(event.currentTarget.checked)}
            />{" "}
            Dev mode
          </label>
          <label className="checkbox-field">
            <input type="radio" name="preview-target" defaultChecked /> Single target
          </label>
          <label className="checkbox-field">
            <input type="radio" name="preview-target" /> Multiple targets
          </label>
        </div>
      </Panel>

      <Panel>
        <PanelHeading>
          <h2>Results and feedback</h2>
        </PanelHeading>
        <div className="ui-preview-actions">
          <Chip>Equipped</Chip>
          <span className="ui-preview-success">Import complete</span>
          <CalculationStatus busy label="Calculating" />
          <CalculationStatus busy progress={0.65} label="Simulating 65%" />
        </div>
        <table className="ui-preview-table">
          <caption>Damage by skill</caption>
          <thead>
            <tr>
              <th scope="col">Skill</th>
              <th scope="col">Damage</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Skill A</td>
              <td>9,026</td>
            </tr>
            <tr>
              <td>Skill B</td>
              <td>6,284</td>
            </tr>
          </tbody>
        </table>
        <p className="array-editor-empty">No saved builds yet.</p>
        <details>
          <summary>Calculation details</summary>
          <p>Damage values are sample data.</p>
        </details>
      </Panel>

      <Panel>
        <PanelHeading>
          <h2>Dialogs and links</h2>
        </PanelHeading>
        <div className="ui-preview-actions">
          <Button variant="secondary" onClick={() => setDialog(true)}>
            Preview dialog
          </Button>
          <a href="./">Open simulator</a>
        </div>
        <Dialog open={dialog} onClose={() => setDialog(false)} label="Example confirmation">
          <h2>Example confirmation</h2>
          <p>Choose an action to close this preview.</p>
          <div className="ui-preview-actions">
            <Button variant="secondary" onClick={() => setDialog(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => setDialog(false)}>
              Confirm
            </Button>
          </div>
        </Dialog>
      </Panel>
    </main>
  )
}

createRoot(document.getElementById("root")!).render(<UiPreview />)
