import type { CountryCode } from 'libphonenumber-js'
import { useId } from 'react'
import { countries } from '../lib/contact'
import { inputClass } from './ui'

export function PhoneField({
  value,
  country,
  onValue,
  onCountry,
  error,
}: {
  value: string
  country: CountryCode
  onValue: (value: string) => void
  onCountry: (country: CountryCode) => void
  error?: string | null
}) {
  const id = useId()
  const dial = countries.find((option) => option.code === country)?.dial
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        Número de celular
      </label>
      <div className="flex gap-2">
        <div className="relative shrink-0">
          <span aria-hidden className={`${inputClass} flex w-28 items-center gap-1.5 tabular-nums`}>
            {country} +{dial}
          </span>
          <select
            aria-label="País"
            value={country}
            onChange={(event) => onCountry(event.target.value as CountryCode)}
            className="absolute inset-0 w-full opacity-0"
          >
            {countries.map((option) => (
              <option key={option.code} value={option.code}>
                {option.name} (+{option.dial})
              </option>
            ))}
          </select>
        </div>
        <input
          id={id}
          type="tel"
          autoComplete="tel"
          value={value}
          onChange={(event) => onValue(event.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-note` : undefined}
          className={`${inputClass} tabular-nums`}
        />
      </div>
      {error && (
        <p id={`${id}-note`} className="mt-1.5 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
