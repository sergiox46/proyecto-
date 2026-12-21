import { useEffect, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { ADMIN } from '../../config.js';
import { useApp } from '../../context/AppContext.jsx';
import { navigate } from '../../lib/router.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const MIN = 4;
const MAX = 6;

/** Teclado numérico para el PIN del panel, con límite de intentos y bloqueo temporal. */
export default function PinGate() {
  const { api, user, unlockAdmin } = useApp();
  const [pin, setPin] = useState('');
  const [status, setStatus] = useState({ error: '', remaining: ADMIN.maxAttempts, lockedUntil: null });
  const [checking, setChecking] = useState(false);
  const [shake, setShake] = useState(false);
  const [now, setNow] = useState(Date.now());
  const expected = ADMIN.pin.length >= MIN ? ADMIN.pin.length : null; // en Supabase no se conoce: se usa el botón Entrar
  const locked = status.lockedUntil && status.lockedUntil > now;

  useEffect(() => {
    api.admin.lockStatus?.().then((s) => s && setStatus((st) => ({ ...st, ...s })));
  }, [api]);

  useEffect(() => {
    if (!status.lockedUntil) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [status.lockedUntil]);

  const submit = async (value = pin) => {
    if (value.length < MIN || checking || locked) return;
    setChecking(true);
    try {
      const res = await api.admin.verifyPin(user, value);
      if (res.ok) return unlockAdmin(user.id);
      setShake(true);
      setTimeout(() => setShake(false), 450);
      setPin('');
      setNow(Date.now());
      setStatus({
        error: res.lockedUntil ? 'Demasiados intentos.' : 'PIN incorrecto.',
        remaining: res.remaining ?? 0,
        lockedUntil: res.lockedUntil || null,
      });
    } catch (err) {
      setStatus((s) => ({ ...s, error: err.message }));
      setPin('');
    } finally {
      setChecking(false);
    }
  };

  const press = (k) => {
    if (locked || checking) return;
    if (k === 'del') return setPin((p) => p.slice(0, -1));
    if (!k || pin.length >= MAX) return;
    const next = pin + k;
    setPin(next);
    if (expected && next.length === expected) submit(next);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
      else if (e.key === 'Enter') submit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const seconds = locked ? Math.ceil((status.lockedUntil - now) / 1000) : 0;
  const dots = expected || Math.max(MIN, pin.length);

  return (
    <div className="screen pin-gate">
      <button className="icon-btn pin-close" onClick={() => navigate('/perfil')} aria-label="Salir"><Icon name="x" /></button>
      <div className={`pin-lock ${locked ? 'is-locked' : ''}`}><Icon name={locked ? 'lock' : 'shield'} size={34} /></div>
      <h1>Panel de administración</h1>
      <p className="muted center">{locked ? 'Acceso bloqueado temporalmente' : 'Ingresa tu PIN de acceso'}</p>

      <div className={`pin-dots ${shake ? 'shake' : ''} ${status.error && !pin ? 'has-error' : ''}`} aria-label={`${pin.length} dígitos ingresados`}>
        {Array.from({ length: dots }).map((_, i) => <span key={i} className={i < pin.length ? 'filled' : ''} />)}
      </div>

      <div className="pin-message" role="alert" aria-live="assertive">
        {locked ? (
          <span className="denied"><Icon name="lock" size={16} /> Acceso denegado. Intenta de nuevo en {seconds}s</span>
        ) : status.error ? (
          <span className="denied">
            <Icon name="x" size={16} /> {status.error}
            {status.remaining > 0 && status.remaining < ADMIN.maxAttempts && ` Te ${status.remaining === 1 ? 'queda 1 intento' : `quedan ${status.remaining} intentos`}.`}
          </span>
        ) : checking ? (
          <span className="muted">Verificando…</span>
        ) : null}
      </div>

      <div className={`keypad ${locked ? 'is-disabled' : ''}`}>
        {KEYS.map((k, i) =>
          k === '' ? (
            expected ? <span key={i} /> : (
              <button key={i} className="key key-enter" onClick={() => submit()} disabled={pin.length < MIN || locked} aria-label="Entrar"><Icon name="check" size={24} stroke={3} /></button>
            )
          ) : (
            <button key={i} className={`key ${k === 'del' ? 'key-del' : ''}`} onClick={() => press(k)} disabled={locked} aria-label={k === 'del' ? 'Borrar' : k}>
              {k === 'del' ? <Icon name="backspace" size={24} /> : k}
            </button>
          )
        )}
      </div>
    </div>
  );
}
