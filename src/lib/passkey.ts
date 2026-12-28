import { AuthFailure } from '../auth/errors'
import { toFailure } from './data'
import { db } from './supabase'

const cancelled = () => new AuthFailure('No se completó la verificación biométrica. Inténtalo otra vez.', 'passkey_cancelled')

export async function hasPasskey(): Promise<boolean> {
  const { data, error } = await db.auth.passkey.list()
  if (error) throw toFailure(error)
  return data.length > 0
}

export async function registerPasskey() {
  const { error } = await db.auth.registerPasskey()
  if (!error) return
  if (error.name.includes('WebAuthn') || error.name === 'NotAllowedError') throw cancelled()
  throw toFailure(error)
}

/**
 * Pide huella, rostro o PIN del equipo y abre una sesión nueva firmada por Supabase Auth con
 * amr=passkey. El reto lo genera y lo comprueba el servidor; el navegador no decide nada.
 */
export async function verifyPasskey(expectedUserId: string) {
  if (!('PublicKeyCredential' in window) || !PublicKeyCredential.parseRequestOptionsFromJSON) {
    throw new AuthFailure('Este navegador no admite passkeys. Actualízalo o usa otro.', 'passkey_unsupported')
  }
  const { data: challenge, error } = await db.auth.passkey.startAuthentication()
  if (error) throw toFailure(error)
  const publicKey = PublicKeyCredential.parseRequestOptionsFromJSON(challenge.options as unknown as PublicKeyCredentialRequestOptionsJSON)
  // La librería deja "preferred"; aquí exigimos que el dispositivo identifique a la persona.
  publicKey.userVerification = 'required'
  const credential = (await navigator.credentials.get({ publicKey }).catch(() => null)) as PublicKeyCredential | null
  if (!credential) throw cancelled()
  const result = await db.auth.passkey.verifyAuthentication({ challengeId: challenge.challenge_id, credential: credential.toJSON() as never })
  if (result.error) throw toFailure(result.error)
  if (result.data?.user?.id !== expectedUserId) {
    await db.auth.signOut({ scope: 'local' })
    throw new AuthFailure('Esa passkey es de otra cuenta. Vuelve a entrar con la tuya.', 'passkey_mismatch')
  }
}
