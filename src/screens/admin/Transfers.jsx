import { useState } from 'react';
import Icon from '../../components/Icon.jsx';
import Sheet from '../../components/Sheet.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { formatHourRange, formatShortDate } from '../../utils/date.js';
import { formatMoney } from '../../utils/format.js';
import { bookingStatusInfo } from '../../utils/payments.js';
import { paymentMethodLabel } from '../../utils/booking.js';

/** Validación de transferencias + historial de pagos recientes. */
export default function Transfers({ bookings, reload }) {
  const { api, user, courts, toast, refreshBookings } = useApp();
  const [busy, setBusy] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [proof, setProof] = useState(null);

  if (!bookings) return <div className="skeleton" style={{ height: 160 }} />;

  const courtName = (id) => courts.find((c) => c.id === id)?.name || 'Cancha';
  const pending = bookings.filter((b) => b.status === 'pending' && b.payment?.method === 'transfer').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const recent = bookings
    .filter((b) => b.payment && b.payment.method !== 'none' && !(b.status === 'pending' && b.payment.method === 'transfer'))
    .sort((a, b) => (b.payment.paidAt || b.createdAt).localeCompare(a.payment.paidAt || a.createdAt))
    .slice(0, 8);

  const review = async (b, approve, note = '') => {
    setBusy(b.id);
    try {
      await api.admin.reviewTransfer(user, b.id, approve, note);
      await Promise.all([reload(), refreshBookings()]);
      toast(approve ? `Reserva ${b.code} confirmada` : `Transferencia rechazada. Horario liberado.`);
      setRejecting(null);
      setReason('');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <section>
        <div className="section-head"><h2>Por validar</h2><span className="muted small">{pending.length} pendientes</span></div>
        <div className="transfer-list">
          {pending.map((b) => (
            <article key={b.id} className="card transfer">
              <div className="transfer-top">
                <div>
                  <strong>{b.userName}</strong>
                  <small className="muted">{b.userContact}</small>
                </div>
                <strong className="transfer-amount">{formatMoney(b.payment.deposit)}</strong>
              </div>
              <div className="transfer-meta">
                <span><Icon name="pin" size={14} /> {courtName(b.courtId)}</span>
                <span><Icon name="calendar" size={14} /> {formatShortDate(b.date)} · {formatHourRange(b.hours)}</span>
                <span><Icon name="ticket" size={14} /> Ref. <strong>{b.payment.reference}</strong> · {b.code}</span>
                <span className="muted small">Total {formatMoney(b.total)} · saldo en cancha {formatMoney(b.payment.balance)}</span>
              </div>
              {b.payment.proof ? (
                <button className="proof-thumb" onClick={() => setProof(b.payment.proof)}><img src={b.payment.proof} alt="Comprobante" /> <span>Ver comprobante</span></button>
              ) : (
                <p className="muted small">Sin foto del comprobante: verifica la referencia en tu banco.</p>
              )}
              <div className="row-2">
                <button className="btn btn-danger-ghost" disabled={busy === b.id} onClick={() => setRejecting(b)}><Icon name="x" size={18} /> Rechazar</button>
                <button className="btn btn-primary" disabled={busy === b.id} onClick={() => review(b, true)}><Icon name="check" size={18} /> {busy === b.id ? 'Guardando…' : 'Aprobar'}</button>
              </div>
            </article>
          ))}
          {!pending.length && (
            <div className="empty compact"><span className="empty-icon"><Icon name="check" size={30} /></span><p>No hay transferencias pendientes.</p></div>
          )}
        </div>
      </section>

      <section>
        <div className="section-head"><h2>Pagos recientes</h2></div>
        <ul className="payments-log card">
          {recent.map((b) => {
            const info = bookingStatusInfo(b);
            return (
              <li key={b.id}>
                <span className="grow">
                  <strong>{b.userName}</strong>
                  <small className="muted">{courtName(b.courtId)} · {paymentMethodLabel(b.payment)}</small>
                </span>
                <span className="right">
                  <strong>{formatMoney(b.payment.deposit)}</strong>
                  <span className={`badge badge-${info.tone}`}>{b.status === 'confirmed' ? 'Cobrado' : info.label}</span>
                </span>
              </li>
            );
          })}
          {!recent.length && <li className="muted small">Aún no hay pagos.</li>}
        </ul>
      </section>

      <Sheet open={Boolean(rejecting)} onClose={() => setRejecting(null)} title="Rechazar transferencia">
        {rejecting && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); review(rejecting, false, reason.trim()); }}>
            <p className="muted">La reserva <strong className="text">{rejecting.code}</strong> se marcará como rechazada y el horario quedará libre.</p>
            <label className="field">
              <span>Motivo (lo verá el jugador)</span>
              <div className="input-wrap"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej. No encontramos la transferencia" /></div>
            </label>
            <button className="btn btn-danger btn-lg btn-block" disabled={busy === rejecting.id}>Rechazar y liberar horario</button>
          </form>
        )}
      </Sheet>
      <Sheet open={Boolean(proof)} onClose={() => setProof(null)} title="Comprobante">
        {proof && <img src={proof} alt="Comprobante de transferencia" className="proof-full" />}
      </Sheet>
    </>
  );
}
