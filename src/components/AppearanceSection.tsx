import { useState } from 'react'
import { COLORS, savedColor, savedMode, setColor, setMode, type Mode } from '../lib/theme'

const MODES: [Mode, string][] = [['light', 'Light'], ['dark', 'Dark'], ['system', 'Match device']]

export default function AppearanceSection() {
  const [mode, choose] = useState(savedMode)
  const [color, pick] = useState<string>(savedColor)
  return (
    <section id="appearance" className="panel section">
      <h2>Appearance</h2>
      <p className="muted">Changes apply straight away and stay on this device.</p>
      <fieldset className="options">
        <legend>Mode</legend>
        {MODES.map(([value, label]) => (
          <label key={value}>
            <input type="radio" name="mode" checked={mode === value} onChange={() => { setMode(value); choose(value) }} />
            {label}
          </label>
        ))}
      </fieldset>
      <fieldset className="options">
        <legend>Colour</legend>
        {COLORS.map(([value, label, swatch]) => (
          <label key={value}>
            <input type="radio" name="accent" checked={color === value} onChange={() => { setColor(value); pick(value) }} />
            <span className="swatch" style={{ background: swatch }} aria-hidden="true" />
            {label}
          </label>
        ))}
      </fieldset>
    </section>
  )
}
