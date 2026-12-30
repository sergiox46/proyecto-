import { useAuth } from '../auth/AuthProvider'
import { SHOW_DIAGNOSTICS } from '../config'
import { FailureNotice } from './ui'

/** Comprueba la configuración real de Auth y avisa al desarrollador de lo que falta. */
export function SettingsWarnings() {
  const { settings, settingsError } = useAuth()
  if (!SHOW_DIAGNOSTICS) return null
  if (settingsError) return <FailureNotice failure={settingsError} />
  if (!settings) return null

  const warnings = [
    settings.emailAutoconfirm &&
      'PELIGRO: "Confirm email" está apagado. Los correos quedan verificados sin enviar ningún código.',
    settings.phoneAutoconfirm &&
      'PELIGRO: "Confirm phone" está apagado. Los celulares quedan verificados sin enviar ningún SMS.',
    !settings.email && 'El proveedor Email está apagado.',
    !settings.phone && 'El proveedor Phone está apagado: nadie podrá verificar su celular ni reservar.',
    !settings.google && 'Google está apagado.',
    !settings.facebook && 'Facebook está apagado.',
  ].filter((warning) => warning !== false)
  if (!warnings.length) return null

  return (
    <details className="rounded-xl border border-dashed border-muted p-4 text-sm" open={settings.emailAutoconfirm || settings.phoneAutoconfirm}>
      <summary className="cursor-pointer font-semibold">
        Para el desarrollador: {warnings.length} {warnings.length === 1 ? 'aviso' : 'avisos'} de configuración
      </summary>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-muted">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
      <p className="mt-2 text-muted">Guía: docs/configurar-auth.md</p>
    </details>
  )
}
