const KEY = 'canchaya:invite'
/** Recuerda la invitación si quien la abre todavía tiene que registrarse o verificarse. */
export function rememberInvite(path: string) {
  const code = /^\/unirse\/([0-9a-f]+)$/.exec(path)?.[1]
  if (code) sessionStorage.setItem(KEY, code)
}
export const pendingInvite = () => sessionStorage.getItem(KEY)
export const clearInvite = () => sessionStorage.removeItem(KEY)
