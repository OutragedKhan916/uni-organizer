import { useId } from 'react'
import { EVENT_COLORS } from '../lib/colors'

/** The subject's colour on Google Calendar. */
export default function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const name = useId()
  return (
    <fieldset className="color-picker">
      <legend>Calendar colour: {EVENT_COLORS[value]?.name}</legend>
      {Object.entries(EVENT_COLORS).map(([id, color]) => (
        <label key={id} title={color.name}>
          <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />
          <span className="sr-only">{color.name}</span>
          <i style={{ background: color.hex }} aria-hidden="true" />
        </label>
      ))}
    </fieldset>
  )
}
