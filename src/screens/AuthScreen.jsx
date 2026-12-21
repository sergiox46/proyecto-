import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { COUNTRY_CODES } from '../config.js';
import { useApp } from '../context/AppContext.jsx';
import { isDemoMode } from '../services/api.js';

/**
 * Acceso con correo/contraseña o teléfono + OTP.
 * `embedded` = se muestra dentro de una hoja (por ejemplo, al confirmar una reserva como invitado).
 */
export default function AuthScreen({ embedded = false, onDone, reason }) {
  const { api, signedIn, enterAsGuest, toast } = useApp();
  const [method, setMethod] = useState('phone');
  const [mode, setMode] = useState('login'); // login | register

  const finish = (user) => {
    signedIn(user);
    toast(`¡Bienvenido, ${user.name.split(' ')[0]}!`);
    onDone?.(user);
  };

  const demo = async () => finish(await api.auth.signInDemo());

  return (
    <div className={embedded ? 'auth auth-embedded' : 'auth'}>
      {!embedded && (
        <div className="auth-hero">
          <div className="auth-logo">
            <img src={`${import.meta.env.BASE_URL}icons/icon.svg`} alt="" width="56" height="56" />
          </div>
          <h1>Tu cancha, <span className="accent">en segundos</span></h1>
          <p className="muted">Encuentra canchas sintéticas cerca, mira horarios libres y reserva sin llamar.</p>
        </div>
      )}
      {embedded && reason && <p className="auth-reason"><Icon name="lock" size={18} /> {reason}</p>}

      <div className="segmented" role="tablist">
        <button role="tab" aria-selected={method === 'phone'} className={method === 'phone' ? 'active' : ''} onClick={() => setMethod('phone')}>
          <Icon name="phone" size={18} /> Teléfono
        </button>
        <button role="tab" aria-selected={method === 'email'} className={method === 'email' ? 'active' : ''} onClick={() => setMethod('email')}>
          <Icon name="mail" size={18} /> Correo
        </button>
      </div>

      {method === 'email' ? <EmailForm api={api} mode={mode} setMode={setMode} onSuccess={finish} /> : <PhoneForm api={api} onSuccess={finish} toast={toast} />}

      {isDemoMode && (
        <button className="btn btn-ghost btn-block" onClick={demo}>
          <Icon name="bolt" size={18} /> Entrar con cuenta demo
        </button>
      )}

      {!embedded && (
        <button className="btn btn-outline btn-lg btn-block" onClick={enterAsGuest}>
          <Icon name="search" size={20} /> Explorar canchas primero
        </button>
      )}
      <p className="fine-print">Al continuar aceptas los Términos y la Política de privacidad.</p>
    </div>
  );
}

function EmailForm({ api, mode, setMode, onSuccess }) {
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [show, setShow] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && form.name.trim().length < 2) return setError('Escribe tu nombre.');
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError('Escribe un correo válido.');
    if (form.password.length < 6) return setError('La contraseña debe tener al menos 6 caracteres.');
    setLoading(true);
    try {
      const user = mode === 'register' ? await api.auth.signUpWithEmail(form) : await api.auth.signInWithEmail(form);
      onSuccess(user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="form" onSubmit={submit} noValidate>
      {mode === 'register' && (
        <label className="field">
          <span>Nombre</span>
          <div className="input-wrap"><Icon name="user" size={18} /><input value={form.name} onChange={set('name')} placeholder="¿Cómo te llamas?" autoComplete="name" /></div>
        </label>
      )}
      <label className="field">
        <span>Correo electrónico</span>
        <div className="input-wrap"><Icon name="mail" size={18} /><input type="email" inputMode="email" value={form.email} onChange={set('email')} placeholder="tucorreo@ejemplo.com" autoComplete="email" /></div>
      </label>
      <label className="field">
        <span>Contraseña</span>
        <div className="input-wrap">
          <Icon name="lock" size={18} />
          <input type={show ? 'text' : 'password'} value={form.password} onChange={set('password')} placeholder="Mínimo 6 caracteres" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} />
          <button type="button" className="link-btn" onClick={() => setShow(!show)}>{show ? 'Ocultar' : 'Ver'}</button>
        </div>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg btn-block" disabled={loading}>
        {loading ? 'Un momento…' : mode === 'register' ? 'Crear cuenta' : 'Iniciar sesión'}
      </button>
      <p className="center muted">
        {mode === 'register' ? '¿Ya tienes cuenta? ' : '¿Primera vez aquí? '}
        <button type="button" className="link-btn accent" onClick={() => setMode(mode === 'register' ? 'login' : 'register')}>
          {mode === 'register' ? 'Inicia sesión' : 'Regístrate gratis'}
        </button>
      </p>
    </form>
  );
}

function PhoneForm({ api, onSuccess, toast }) {
  const [country, setCountry] = useState(COUNTRY_CODES[0]);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [step, setStep] = useState('phone'); // phone | code
  const [code, setCode] = useState(['', '', '', '', '', '']);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(0);
  const inputs = useRef([]);
  const fullPhone = `${country.code}${phone.replace(/\D/g, '')}`;

  useEffect(() => {
    if (timer <= 0) return;
    const t = setTimeout(() => setTimer(timer - 1), 1000);
    return () => clearTimeout(t);
  }, [timer]);

  const send = async (e) => {
    e?.preventDefault();
    setError('');
    if (phone.replace(/\D/g, '').length < 7) return setError('Escribe un número de teléfono válido.');
    setLoading(true);
    try {
      const res = await api.auth.sendOtp(fullPhone);
      setStep('code');
      setTimer(45);
      setCode(['', '', '', '', '', '']);
      if (res.demoCode) toast(`Modo demo: tu código es ${res.demoCode}`);
      setTimeout(() => inputs.current[0]?.focus(), 50);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const verify = async (digits = code) => {
    const value = digits.join('');
    if (value.length < 6) return setError('Escribe los 6 dígitos.');
    setError('');
    setLoading(true);
    try {
      onSuccess(await api.auth.verifyOtp(fullPhone, value, name));
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  };

  const onDigit = (i, v) => {
    const clean = v.replace(/\D/g, '');
    const next = [...code];
    if (clean.length > 1) {
      clean.slice(0, 6).split('').forEach((d, j) => (next[j] = d));
      setCode(next);
      inputs.current[Math.min(clean.length, 5)]?.focus();
      if (clean.length >= 6) verify(next);
      return;
    }
    next[i] = clean;
    setCode(next);
    if (clean && i < 5) inputs.current[i + 1]?.focus();
    if (clean && i === 5 && next.every(Boolean)) verify(next);
  };

  if (step === 'code') {
    return (
      <div className="form">
        <div className="otp-head">
          <p>Enviamos un código por SMS a</p>
          <strong>{country.flag} {country.code} {phone}</strong>
          <button className="link-btn accent" onClick={() => setStep('phone')}>Cambiar número</button>
        </div>
        <div className="otp-inputs">
          {code.map((d, i) => (
            <input
              key={i}
              ref={(el) => (inputs.current[i] = el)}
              value={d}
              onChange={(e) => onDigit(i, e.target.value)}
              onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && inputs.current[i - 1]?.focus()}
              inputMode="numeric"
              autoComplete={i === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              aria-label={`Dígito ${i + 1}`}
            />
          ))}
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg btn-block" onClick={() => verify()} disabled={loading}>
          {loading ? 'Verificando…' : 'Verificar y entrar'}
        </button>
        <p className="center muted">
          {timer > 0 ? `Reenviar código en ${timer}s` : <button className="link-btn accent" onClick={send}>Reenviar código</button>}
        </p>
      </div>
    );
  }

  return (
    <form className="form" onSubmit={send} noValidate>
      <label className="field">
        <span>Número de celular</span>
        <div className="phone-row">
          <div className="select-wrap">
            <select value={COUNTRY_CODES.indexOf(country)} onChange={(e) => setCountry(COUNTRY_CODES[e.target.value])} aria-label="Código de país">
              {COUNTRY_CODES.map((c, i) => (
                <option key={c.name} value={i}>{c.flag} {c.code} {c.name}</option>
              ))}
            </select>
            <span className="select-display">{country.flag} {country.code}</span>
          </div>
          <div className="input-wrap grow">
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="300 123 4567" autoComplete="tel-national" />
          </div>
        </div>
      </label>
      <label className="field">
        <span>Nombre <small className="muted">(solo si es tu primera vez)</small></span>
        <div className="input-wrap"><Icon name="user" size={18} /><input value={name} onChange={(e) => setName(e.target.value)} placeholder="¿Cómo te llamas?" autoComplete="name" /></div>
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg btn-block" disabled={loading}>
        {loading ? 'Enviando…' : 'Enviar código'}
      </button>
    </form>
  );
}
