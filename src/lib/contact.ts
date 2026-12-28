import { getCountryCallingCode, isSupportedCountry, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js'
import { DEFAULT_COUNTRY } from '../config'
import type { Channel } from '../auth/types'

const CODES: CountryCode[] = [
  'AR', 'BO', 'BR', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'SV', 'ES', 'US',
  'GT', 'HN', 'MX', 'NI', 'PA', 'PY', 'PE', 'PR', 'UY', 'VE',
]
export const defaultCountry: CountryCode = isSupportedCountry(DEFAULT_COUNTRY) ? DEFAULT_COUNTRY : 'EC'

const names = new Intl.DisplayNames(['es'], { type: 'region' })
export const countries = [...new Set([defaultCountry, ...CODES])]
  .map((code) => ({ code, name: names.of(code) ?? code, dial: getCountryCallingCode(code) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'es'))

/** Devuelve el número en E.164, o null si no es válido para ese país. */
export function parsePhone(input: string, country: CountryCode): string | null {
  const parsed = parsePhoneNumberFromString(input, country)
  return parsed?.isValid() ? parsed.number : null
}

export function parseEmail(input: string): string | null {
  const email = input.trim().toLowerCase()
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email) ? email : null
}

export function formatContact(channel: Channel, value: string): string {
  return channel === 'phone' ? (parsePhoneNumberFromString(value)?.formatInternational() ?? value) : value
}
