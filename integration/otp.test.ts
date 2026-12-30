/**
 * Prueba los OTP contra el Supabase local de verdad (Auth + correo en Mailpit + triggers).
 * Requiere `npx supabase start`. Ejecuta: npm run test:otp
 */
import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { createSupabaseBackend } from '../src/auth/supabaseBackend'
import { newClient } from '../src/lib/supabase'
import type { AuthBackend, SessionUser } from '../src/auth/types'

const TEST_PHONE = '+593990000002' // auth.sms.test_otp en supabase/config.jsonc
const TEST_CODE = '123456'

const status = execFileSync('npx', ['supabase', 'status', '-o', 'env'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
const read = (name: string) => new RegExp(`^${name}="?([^"\\n]+)`, 'm').exec(status)?.[1] ?? ''
const url = read('API_URL')
if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error('Esta prueba solo se ejecuta contra Supabase local')

const admin = createClient(url, read('SECRET_KEY'), { auth: { persistSession: false } })
const newBackend = () => createSupabaseBackend(newClient(url, read('PUBLISHABLE_KEY')), url, read('PUBLISHABLE_KEY'))
const newEmail = () => `otp-${crypto.randomUUID()}@test.dev`

async function removeTestUsers() {
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 })
  if (error) throw error
  const mine = data.users.filter((u) => u.email?.startsWith('otp-') || `+${u.phone}` === TEST_PHONE)
  await Promise.all(mine.map((u) => admin.auth.admin.deleteUser(u.id)))
}
beforeAll(removeTestUsers)
afterEach(removeTestUsers)

async function codeSentTo(email: string): Promise<string> {
  for (let attempt = 0; attempt < 25; attempt++) {
    const list = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()
    if (list.messages[0]) {
      const message = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${list.messages[0].ID}`)).json()
      const code = /\b\d{6}\b/.exec(message.Text)?.[0]
      if (!code) throw new Error(`El correo llegó sin código. Revisa {{ .Token }} en la plantilla:\n${message.Text}`)
      return code
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`No llegó ningún correo a ${email}`)
}

function watchUser(backend: AuthBackend) {
  let user: SessionUser | null = null
  backend.onUser((next) => (user = next))
  return () => user!
}

it('registro con contraseña → correo → celular, todo en la misma cuenta', async () => {
  const backend = newBackend()
  const user = watchUser(backend)
  const email = newEmail()

  expect(await backend.signUp({ fullName: 'Ana', email, password: 'cancha123' })).toBe('code_sent')
  await expect(backend.signInWithPassword(email, 'cancha123')).rejects.toMatchObject({ code: 'email_not_confirmed' })
  await expect(backend.verifyLoginCode({ channel: 'email', value: email }, '000000')).rejects.toMatchObject({ code: 'otp_expired' })
  await backend.verifyLoginCode({ channel: 'email', value: email }, await codeSentTo(email))
  const { id } = user()
  expect(await backend.fetchProfile(id)).toMatchObject({ full_name: 'Ana', role: 'player', email_verified: true, phone_verified: false })

  const phone = { channel: 'phone', value: TEST_PHONE } as const
  expect(await backend.sendContactCode(phone)).toBe('code_sent')
  expect((await backend.fetchProfile(id)).phone_verified).toBe(false)
  await backend.verifyContactCode(phone, TEST_CODE)
  expect(user().id).toBe(id)
  expect(await backend.fetchProfile(id)).toMatchObject({ phone: TEST_PHONE, phone_verified: true, email_verified: true })
}, 20_000)

it('entrada con celular → añade y verifica un correo en la misma cuenta', async () => {
  const backend = newBackend()
  const user = watchUser(backend)
  const phone = { channel: 'phone', value: TEST_PHONE } as const
  await backend.sendLoginCode(phone)
  await backend.verifyLoginCode(phone, TEST_CODE)
  const { id } = user()
  expect(await backend.fetchProfile(id)).toMatchObject({ phone_verified: true, email_verified: false })

  const email = { channel: 'email', value: newEmail() } as const
  await backend.sendContactCode(email)
  await backend.verifyContactCode(email, await codeSentTo(email.value))
  expect(user().id).toBe(id)
  expect(await backend.fetchProfile(id)).toMatchObject({ phone_verified: true, email_verified: true })
}, 20_000)

it('avisa si el correo ya tiene cuenta, en vez de esperar un código que no llegará', async () => {
  const email = newEmail()
  const first = newBackend()
  await first.sendLoginCode({ channel: 'email', value: email })
  await first.verifyLoginCode({ channel: 'email', value: email }, await codeSentTo(email))
  await expect(newBackend().signUp({ fullName: 'Otra', email, password: 'cancha123' })).rejects.toMatchObject({ code: 'user_already_exists' })
}, 20_000)

it('un SMS a un número real falla con ayuda para configurar Twilio', async () => {
  await expect(newBackend().sendLoginCode({ channel: 'phone', value: '+593991112233' })).rejects.toMatchObject({
    code: 'sms_send_failed',
    extra: { dev: { steps: expect.any(Array) } },
  })
}, 20_000)
