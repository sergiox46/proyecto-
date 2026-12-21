import { useEffect, useMemo, useState } from 'react';
import Icon from '../../components/Icon.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { formatMoney } from '../../utils/format.js';
import { computeDeposit } from '../../utils/payments.js';

const PERCENTS = [20, 30, 50, 100];

/** "Ajustes de Anticipo y Pagos": los cambios aplican de inmediato a las reservas nuevas. */
export default function PaymentSettings() {
  const { settings, updateSettings, courts, toast } = useApp();
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => setDraft(settings), [settings]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(settings);
  const set = (k, v) => setDraft((d) => ({ ...d, [k]: v }));
  const setMethod = (k, v) => setDraft((d) => ({ ...d, methods: { ...d.methods, [k]: v } }));
  const setTransfer = (k, v) => setDraft((d) => ({ ...d, transfer: { ...d.transfer, [k]: v } }));

  const errors = useMemo(() => {
    const e = [];
    if (draft.depositRequired) {
      if (!draft.methods.card && !draft.methods.transfer) e.push('Activa al menos un método de pago.');
      if (draft.depositType === 'percent' && !(draft.depositPercent > 0 && draft.depositPercent <= 100)) e.push('El porcentaje debe estar entre 1 y 100.');
      if (draft.depositType === 'fixed' && !(draft.depositFixed > 0)) e.push('Indica un monto fijo mayor a 0.');
      if (draft.methods.transfer && (!draft.transfer.bank.trim() || !draft.transfer.accountNumber.trim() || !draft.transfer.holder.trim()))
        e.push('Completa banco, número de cuenta y titular para la transferencia.');
    }
    return e;
  }, [draft]);

  const sample = courts[0]?.pricePerHour || 100000;
  const preview = computeDeposit(draft, sample);

  const save = async () => {
    if (errors.length) return toast(errors[0], 'error');
    setSaving(true);
    try {
      await updateSettings({
        ...draft,
        depositPercent: Number(draft.depositPercent),
        depositFixed: Number(draft.depositFixed),
      });
      toast('Ajustes guardados. Ya aplican a las reservas nuevas.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={`form settings ${dirty ? 'has-savebar' : ''}`}>
      <h2 className="section-title"><Icon name="money" size={20} /> Ajustes de Anticipo y Pagos</h2>

      <section className="card setting-block">
        <Toggle
          label="Anticipo obligatorio"
          help="Si está activo, ninguna reserva se confirma sin pagar el anticipo."
          checked={draft.depositRequired}
          onChange={(v) => set('depositRequired', v)}
        />
      </section>

      <fieldset className="card setting-block" disabled={!draft.depositRequired}>
        <legend>Tipo de cobro</legend>
        <div className="segmented">
          <button type="button" className={draft.depositType === 'percent' ? 'active' : ''} onClick={() => set('depositType', 'percent')}>Porcentaje</button>
          <button type="button" className={draft.depositType === 'fixed' ? 'active' : ''} onClick={() => set('depositType', 'fixed')}>Monto fijo</button>
        </div>
        {draft.depositType === 'percent' ? (
          <>
            <div className="chips-wrap">
              {PERCENTS.map((p) => (
                <button type="button" key={p} className={`chip ${Number(draft.depositPercent) === p ? 'chip-active' : ''}`} onClick={() => set('depositPercent', p)}>{p}%</button>
              ))}
            </div>
            <label className="field">
              <span>Otro porcentaje</span>
              <div className="input-wrap"><input type="number" inputMode="numeric" min="1" max="100" value={draft.depositPercent} onChange={(e) => set('depositPercent', e.target.value)} /><span className="muted">%</span></div>
            </label>
          </>
        ) : (
          <label className="field">
            <span>Monto fijo por reserva</span>
            <div className="input-wrap"><span className="muted">$</span><input type="number" inputMode="numeric" min="0" step="1000" value={draft.depositFixed} onChange={(e) => set('depositFixed', e.target.value)} /></div>
            <small className="muted">Si el total es menor, se cobra el total.</small>
          </label>
        )}
        <div className="preview">
          <Icon name="info" size={16} />
          <span>Ejemplo: reserva de {formatMoney(sample)} → anticipo <strong className="accent">{formatMoney(preview.deposit)}</strong>, saldo en cancha {formatMoney(preview.balance)}</span>
        </div>
      </fieldset>

      <fieldset className="card setting-block" disabled={!draft.depositRequired}>
        <legend>Métodos habilitados</legend>
        <Toggle icon="card" label="Tarjeta" help="Débito o crédito, confirmación inmediata." checked={draft.methods.card} onChange={(v) => setMethod('card', v)} />
        <Toggle icon="bank" label="Transferencia bancaria" help="Requiere validación manual en la pestaña Pagos." checked={draft.methods.transfer} onChange={(v) => setMethod('transfer', v)} />
      </fieldset>

      {draft.methods.transfer && (
        <fieldset className="card setting-block" disabled={!draft.depositRequired}>
          <legend>Datos para transferencia</legend>
          <Field label="Banco o billetera" value={draft.transfer.bank} onChange={(v) => setTransfer('bank', v)} placeholder="Bancolombia, Nequi, Daviplata…" />
          <Field label="Tipo de cuenta" value={draft.transfer.accountType} onChange={(v) => setTransfer('accountType', v)} placeholder="Ahorros / Corriente" />
          <Field label="Número de cuenta o celular" value={draft.transfer.accountNumber} onChange={(v) => setTransfer('accountNumber', v)} placeholder="000-000000-00" />
          <Field label="Titular" value={draft.transfer.holder} onChange={(v) => setTransfer('holder', v)} placeholder="Nombre o razón social" />
          <Field label="Documento del titular" value={draft.transfer.holderId} onChange={(v) => setTransfer('holderId', v)} placeholder="NIT / C.C." />
          <label className="field">
            <span>Referencia / instrucciones</span>
            <div className="input-wrap"><textarea rows={3} value={draft.transfer.instructions} onChange={(e) => setTransfer('instructions', e.target.value)} /></div>
          </label>
        </fieldset>
      )}

      {errors.length > 0 && <p className="form-error">{errors[0]}</p>}
      <p className="fine-print">Las reservas ya creadas conservan el anticipo con el que se hicieron.</p>

      {dirty && (
        <div className="save-bar">
          <button className="btn btn-outline" onClick={() => setDraft(settings)}>Descartar</button>
          <button className="btn btn-primary grow" onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      )}
    </div>
  );
}

function Toggle({ label, help, checked, onChange, icon }) {
  return (
    <label className="toggle-row">
      {icon && <span className="toggle-icon"><Icon name={icon} size={20} /></span>}
      <span className="grow">
        <strong>{label}</strong>
        {help && <small className="muted">{help}</small>}
      </span>
      <input type="checkbox" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div className="input-wrap"><input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></div>
    </label>
  );
}
