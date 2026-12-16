import { useState } from 'react'
import { COLORS, savedColor, savedMode, setColor, setMode, type Mode } from '../lib/theme'

/** Value, label, and the icon shown in place of the label (sun and moon). */
const MODES: [Mode, string, string?][] = [
  ['light', 'Light', 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M19 5l-1.5 1.5M6.5 17.5L5 19'],
  ['dark', 'Dark', 'M20 14.5A8 8 0 019.5 4a8 8 0 1010.500 10.500z'],
  ['system', 'Match device'],
]

export default function AppearanceSection() {
  const [mode, choose] = useState(savedMode)
  const [color, pick] = useState<string>(savedColor)
  return (
    <section id="appearance" className="panel section">
      <h2>Appearance</h2>
      <p className="muted">Changes apply straight away and stay on this device.</p>
      <fieldset className="options">
        <legend>Mode</legend>
        {MODES.map(([value, label, icon]) => (
          <label key={value} className={icon ? 'icon-option tip' : undefined} data-tip={icon ? label : undefined}>
            <input type="radio" name="mode" className={icon ? 'sr-only' : undefined} checked={mode === value} onChange={() => { setMode(value); choose(value) }} />
            {icon ? (
              <>
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
                <span className="sr-only">{label}</span>
              </>
            ) : label}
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
