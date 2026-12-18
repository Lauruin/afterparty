import { Field } from './Field.tsx'

/** A text or password input with label and hint (keys are never autofilled or spell-checked). */
export function OnlineField({
  label,
  hint,
  value,
  onChange,
  placeholder,
  secret = false,
  invalid = false,
  url = false,
}: {
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  secret?: boolean
  invalid?: boolean
  url?: boolean
}) {
  return (
    <Field label={label} hint={hint} error={invalid}>
      {(control) => (
        <input
          {...control}
          type={secret ? 'password' : 'text'}
          inputMode={url ? 'url' : undefined}
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid}
          onChange={(e) => onChange(e.target.value)}
          style={{ maxWidth: 520 }}
        />
      )}
    </Field>
  )
}
