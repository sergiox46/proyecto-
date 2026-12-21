import { useEffect, useMemo, useRef, useState } from 'react';
import CourtImage from '../components/CourtImage.jsx';
import Icon from '../components/Icon.jsx';
import LoginPrompt from '../components/LoginPrompt.jsx';
import TopBar from '../components/TopBar.jsx';
import { useApp } from '../context/AppContext.jsx';
import { resizeImage } from '../lib/image.js';
import { navigate } from '../lib/router.js';
import { getCardProvider, isMockPayments } from '../services/payments/index.js';
import { formatHourRange, formatLongDate } from '../utils/date.js';
import { formatMoney } from '../utils/format.js';
import { cardBrand, computeDeposit, depositLabel, expiryValid, formatCardNumber, formatExpiry, luhnValid } from '../utils/payments.js';

/**
 * Paso de anticipo: la reserva NO se confirma hasta pagar (tarjeta)
 * o enviar el comprobante (transferencia, queda "validando pago").
 */
export default function CheckoutScreen({ params }) {
  const { user, courts, settings, refreshSettings, api, refreshBookings, toast } = useApp();
  const court = courts.find((c) => c.id === params.cancha);
  const date = params.fecha;
  const hours = useMemo(() => (params.horas || '').split(',').filter(Boolean).map(Number).sort((a, b) => a - b), [params.horas]);
  const [method, setMethod] = useState(null);
  const [busy, setBusy] = useState(false);

  // Siempre usar los ajustes vigentes al abrir el checkout.
  useEffect(() => {
    refreshSettings();
  }, [refreshSettings]);

  const total = court ? court.pricePerHour * hours.length : 0;
  const calc = computeDeposit(settings, total);
  const activeMethod = calc.methods.includes(method) ? method : calc.methods[0] || null;

  if (!user) {
    return (
      <div className="screen">
        <TopBar back title="Confirmar reserva" />
        <LoginPrompt icon="lock" title="Inicia sesión para reservar" text="Necesitamos tu cuenta para apartar el horario a tu nombre." />
      </div>
    );
  }
  if (!court || !date || !hours.length) {
    return (
      <div className="screen">
        <TopBar back title="Confirmar reserva" />
        <div className="empty"><p>No hay horarios seleccionados.</p><button className="btn btn-primary" onClick={() => navigate('/')}>Buscar cancha</button></div>
      </div>
    );
  }

  const finish = async (booking) => {
    await refreshBookings();
    navigate(`/reserva/${booking.id}`, { nueva: '1' });
  };

  const confirmWithoutDeposit = async () => {
    setBusy(true);
    try {
      await finish(await api.bookings.create({ user, court, date, hours, method: 'none' }));
    } catch (err) {
      toast(err.message, 'error');
      setBusy(false);
    }
  };

  return (
    <div className="screen checkout">
      <TopBar back title="Confirmar reserva" />
      <Steps current={1} />

      <section className="card checkout-summary">
        <div className="checkout-thumb"><CourtImage court={court} /></div>
        <div className="grow">
          <strong>{court.name}</strong>
          <p className="muted small">{court.type} · {court.address}</p>
          <p className="small"><Icon name="calendar" size={14} /> {formatLongDate(date)}</p>
          <p className="small"><Icon name="clock" size={14} /> {formatHourRange(hours)} · {hours.length} {hours.length === 1 ? 'hora' : 'horas'}</p>
        </div>
      </section>

      <section className="card breakdown">
        <div className="breakdown-row"><span className="muted">Total del partido</span><span>{formatMoney(total)}</span></div>
        {calc.required ? (
          <>
            <div className="breakdown-row highlight">
              <span><strong>Anticipo obligatorio hoy</strong><small className="muted">{depositLabel(settings)}</small></span>
              <strong className="accent">{formatMoney(calc.deposit)}</strong>
            </div>
            <div className="breakdown-row"><span className="muted">Saldo a pagar en la cancha</span><span>{formatMoney(calc.balance)}</span></div>
          </>
        ) : (
          <div className="breakdown-row"><span className="muted">Pagas en la cancha</span><span>{formatMoney(total)}</span></div>
        )}
      </section>

      {!calc.required ? (
        <>
          <p className="hint"><Icon name="info" size={16} /> Esta reserva no requiere anticipo. Pagas todo al llegar.</p>
          <button className="btn btn-primary btn-lg btn-block" onClick={confirmWithoutDeposit} disabled={busy}>
            {busy ? 'Confirmando…' : 'Confirmar Reserva'}
          </button>
        </>
      ) : (
        <>
          <h2 className="section-title">¿Cómo pagas el anticipo?</h2>
          <div className="method-picker" role="radiogroup">
            {calc.methods.includes('card') && (
              <button role="radio" aria-checked={activeMethod === 'card'} className={`method ${activeMethod === 'card' ? 'active' : ''}`} onClick={() => setMethod('card')}>
                <Icon name="card" size={26} />
                <strong>Tarjeta</strong>
                <small>Confirmación inmediata</small>
              </button>
            )}
            {calc.methods.includes('transfer') && (
              <button role="radio" aria-checked={activeMethod === 'transfer'} className={`method ${activeMethod === 'transfer' ? 'active' : ''}`} onClick={() => setMethod('transfer')}>
                <Icon name="bank" size={26} />
                <strong>Transferencia</strong>
                <small>Se valida en minutos</small>
              </button>
            )}
          </div>

          {activeMethod === 'card' && (
            <CardCheckout key="card" amount={calc.deposit} court={court} date={date} hours={hours} onDone={finish} />
          )}
          {activeMethod === 'transfer' && (
            <TransferCheckout key="transfer" amount={calc.deposit} court={court} date={date} hours={hours} onDone={finish} />
          )}
        </>
      )}
      <p className="fine-print"><Icon name="lock" size={12} /> Si cancelas, aplica la política de la cancha sobre el anticipo.</p>
    </div>
  );
}

function Steps({ current }) {
  const steps = ['Horario', 'Anticipo', 'Confirmada'];
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={s} className={i < current ? 'done' : i === current ? 'current' : ''}>
          <span className="step-dot">{i < current ? <Icon name="check" size={14} stroke={3} /> : i + 1}</span>
          <small>{s}</small>
        </li>
      ))}
    </ol>
  );
}

/* --------------------------------- Tarjeta --------------------------------- */
function CardCheckout({ amount, court, date, hours, onDone }) {
  const { api, user, toast } = useApp();
  const [provider, setProvider] = useState(null);
  const [card, setCard] = useState({ name: user.name || '', number: '', expiry: '', cvc: '' });
  const [errors, setErrors] = useState({});
  const [state, setState] = useState('idle'); // idle | processing | failed
  const [failMsg, setFailMsg] = useState('');
  const stripeEl = useRef(null);
  const stripeHandle = useRef(null);

  useEffect(() => {
    let alive = true;
    getCardProvider().then(async (p) => {
      if (!alive) return;
      setProvider(p);
      if (!p.usesOwnForm) {
        try {
          stripeHandle.current = await p.mount(stripeEl.current);
        } catch (err) {
          setFailMsg(err.message);
          setState('failed');
        }
      }
    });
    return () => {
      alive = false;
      stripeHandle.current?.destroy();
    };
  }, []);

  const set = (k, v) => setCard((c) => ({ ...c, [k]: v }));
  const brand = cardBrand(card.number);

  const validate = () => {
    if (!provider?.usesOwnForm) return true;
    const e = {};
    if (card.name.trim().length < 3) e.name = 'Escribe el nombre como aparece en la tarjeta.';
    if (!luhnValid(card.number)) e.number = 'Número de tarjeta inválido.';
    if (!expiryValid(card.expiry)) e.expiry = 'Fecha inválida.';
    if (!/^\d{3,4}$/.test(card.cvc)) e.cvc = 'CVV inválido.';
    setErrors(e);
    return !Object.keys(e).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!provider || !validate()) return;
    setState('processing');
    let booking;
    try {
      // 1) Apartar el horario mientras se cobra.
      booking = await api.bookings.create({ user, court, date, hours, method: 'card' });
      // 2) Cobrar el anticipo en la pasarela.
      const result = await provider.pay({
        amount: booking.payment.deposit,
        card,
        booking,
        handle: stripeHandle.current,
        holderName: card.name,
        authToken: await api.auth.getAccessToken(),
      });
      if (result.status === 'approved') {
        // 3) Confirmar la reserva.
        const confirmed = await api.bookings.confirmCardPayment(booking.id, result);
        return onDone(confirmed);
      }
      await api.bookings.failCardPayment(booking.id, result.message);
      setFailMsg(result.message || 'El pago fue rechazado.');
      setState('failed');
    } catch (err) {
      if (booking) await api.bookings.failCardPayment(booking.id, err.message).catch(() => {});
      setFailMsg(err.message);
      setState('failed');
      toast(err.message, 'error');
    }
  };

  if (state === 'processing') {
    return (
      <div className="card pay-status processing" role="status">
        <span className="spinner" />
        <strong>Procesando pago…</strong>
        <p className="muted small">No cierres esta pantalla. Tu horario está apartado.</p>
      </div>
    );
  }

  return (
    <form className="form card pay-card" onSubmit={submit} noValidate>
      {state === 'failed' && (
        <div className="pay-status failed" role="alert">
          <span className="pay-status-icon"><Icon name="x" size={22} stroke={3} /></span>
          <div>
            <strong>Pago rechazado</strong>
            <p className="small">{failMsg} Tu reserva no se confirmó y el horario quedó libre.</p>
          </div>
        </div>
      )}

      {provider?.usesOwnForm !== false ? (
        <>
          <label className="field">
            <span>Nombre en la tarjeta</span>
            <div className={`input-wrap ${errors.name ? 'has-error' : ''}`}><input value={card.name} onChange={(e) => set('name', e.target.value)} autoComplete="cc-name" /></div>
            {errors.name && <small className="form-error">{errors.name}</small>}
          </label>
          <label className="field">
            <span>Número de tarjeta</span>
            <div className={`input-wrap ${errors.number ? 'has-error' : ''}`}>
              <Icon name="card" size={18} />
              <input inputMode="numeric" value={card.number} onChange={(e) => set('number', formatCardNumber(e.target.value))} placeholder="0000 0000 0000 0000" autoComplete="cc-number" />
              {brand && <span className="card-brand">{brand}</span>}
            </div>
            {errors.number && <small className="form-error">{errors.number}</small>}
          </label>
          <div className="row-2">
            <label className="field">
              <span>Vence</span>
              <div className={`input-wrap ${errors.expiry ? 'has-error' : ''}`}><input inputMode="numeric" value={card.expiry} onChange={(e) => set('expiry', formatExpiry(e.target.value))} placeholder="MM/AA" autoComplete="cc-exp" /></div>
              {errors.expiry && <small className="form-error">{errors.expiry}</small>}
            </label>
            <label className="field">
              <span>CVV</span>
              <div className={`input-wrap ${errors.cvc ? 'has-error' : ''}`}><input inputMode="numeric" type="password" maxLength={4} value={card.cvc} onChange={(e) => set('cvc', e.target.value.replace(/\D/g, ''))} placeholder="123" autoComplete="cc-csc" /></div>
              {errors.cvc && <small className="form-error">{errors.cvc}</small>}
            </label>
          </div>
          {isMockPayments && (
            <p className="test-cards">
              <Icon name="info" size={14} /> Pasarela de prueba: <button type="button" className="link-btn accent" onClick={() => setCard((c) => ({ ...c, number: '4242 4242 4242 4242', expiry: '12/30', cvc: '123' }))}>4242… aprueba</button>
              {' · '}
              <button type="button" className="link-btn" onClick={() => setCard((c) => ({ ...c, number: '4000 0000 0000 0002', expiry: '12/30', cvc: '123' }))}>4000…0002 rechaza</button>
            </p>
          )}
        </>
      ) : (
        <div className="field">
          <span>Datos de la tarjeta</span>
          <div className="stripe-field" ref={stripeEl} />
        </div>
      )}

      <button className="btn btn-primary btn-lg btn-block" disabled={!provider}>
        <Icon name="lock" size={18} /> {state === 'failed' ? 'Reintentar pago' : 'Pagar'} {formatMoney(amount)}
      </button>
      <p className="fine-print">Pago seguro{provider?.id === 'stripe' ? ' procesado por Stripe' : ''}. No guardamos los datos de tu tarjeta.</p>
    </form>
  );
}

/* ------------------------------ Transferencia ------------------------------ */
function TransferCheckout({ amount, court, date, hours, onDone }) {
  const { api, user, settings, toast } = useApp();
  const t = settings.transfer;
  const [reference, setReference] = useState('');
  const [proof, setProof] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);

  const copy = (text, label) => navigator.clipboard?.writeText(String(text)).then(() => toast(`${label} copiado`));

  const onProof = async (e) => {
    const file = e.target.files?.[0];
    if (file) setProof(await resizeImage(file, 1000, 0.75));
  };

  const submit = async (e) => {
    e.preventDefault();
    if (reference.trim().length < 4) return setError('Escribe el número de comprobante o referencia de la transferencia.');
    setError('');
    setBusy(true);
    try {
      const booking = await api.bookings.create({ user, court, date, hours, method: 'transfer', transfer: { reference, proof } });
      onDone(booking);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const rows = [
    ['Banco', t.bank],
    ['Tipo de cuenta', t.accountType],
    ['Número de cuenta', t.accountNumber, true],
    ['Titular', t.holder],
    ['Documento', t.holderId],
  ].filter(([, v]) => v);

  return (
    <form className="form" onSubmit={submit} noValidate>
      <section className="card bank-card">
        <div className="bank-amount">
          <small className="muted">Transfiere exactamente</small>
          <strong>{formatMoney(amount)}</strong>
          <button type="button" className="link-btn accent" onClick={() => copy(amount, 'Monto')}><Icon name="copy" size={14} /> Copiar monto</button>
        </div>
        {rows.map(([label, value, copyable]) => (
          <div key={label} className="bank-row">
            <span className="muted">{label}</span>
            <span className="bank-value">
              {value}
              {copyable && <button type="button" className="icon-btn icon-btn-sm" onClick={() => copy(value, label)} aria-label={`Copiar ${label}`}><Icon name="copy" size={16} /></button>}
            </span>
          </div>
        ))}
        {t.instructions && <p className="bank-instructions"><Icon name="info" size={16} /> {t.instructions}</p>}
      </section>

      <label className="field">
        <span>Número de comprobante o referencia</span>
        <div className={`input-wrap ${error ? 'has-error' : ''}`}><Icon name="ticket" size={18} /><input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Ej. 000123456" /></div>
      </label>
      <div className="field">
        <span>Foto del comprobante <small className="muted">(opcional, agiliza la validación)</small></span>
        {proof ? (
          <div className="proof-preview">
            <img src={proof} alt="Comprobante" />
            <button type="button" className="photo-remove" onClick={() => setProof(null)} aria-label="Quitar comprobante"><Icon name="x" size={14} /></button>
          </div>
        ) : (
          <button type="button" className="photo-add proof-add" onClick={() => fileRef.current?.click()}><Icon name="camera" size={22} /><small>Subir captura</small></button>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onProof} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg btn-block" disabled={busy}>
        {busy ? 'Enviando…' : 'Ya transferí · Enviar comprobante'}
      </button>
      <p className="hint"><Icon name="clock" size={16} /> Apartamos tu horario mientras validamos el pago. Te confirmamos en minutos.</p>
    </form>
  );
}
