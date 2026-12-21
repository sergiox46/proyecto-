// Reglas de anticipo y utilidades de tarjeta.

export const DEFAULT_PAYMENT_SETTINGS = {
  depositRequired: true,
  depositType: 'percent', // 'percent' | 'fixed'
  depositPercent: 30,
  depositFixed: 50000,
  methods: { card: true, transfer: true },
  transfer: {
    bank: 'Bancolombia',
    accountType: 'Ahorros',
    accountNumber: '123-456789-01',
    holder: 'Canchas CanchaYa S.A.S.',
    holderId: 'NIT 900.123.456-7',
    instructions: 'Usa tu código de reserva como referencia. Validamos tu transferencia en menos de 30 minutos.',
  },
  updatedAt: null,
};

/** Asegura que la configuración tenga todos los campos (útil al leer datos viejos). */
export function normalizeSettings(s = {}) {
  return {
    ...DEFAULT_PAYMENT_SETTINGS,
    ...s,
    methods: { ...DEFAULT_PAYMENT_SETTINGS.methods, ...(s.methods || {}) },
    transfer: { ...DEFAULT_PAYMENT_SETTINGS.transfer, ...(s.transfer || {}) },
  };
}

/**
 * Calcula el anticipo de una reserva con la configuración vigente.
 * El resultado se guarda dentro de la reserva, así un cambio posterior
 * en los ajustes no altera las reservas ya creadas.
 */
export function computeDeposit(settings, total) {
  const s = normalizeSettings(settings);
  const enabledMethods = Object.entries(s.methods).filter(([, on]) => on).map(([m]) => m);
  if (!s.depositRequired || total <= 0 || !enabledMethods.length) {
    return { required: false, deposit: 0, balance: total, total, rule: 'none', methods: [] };
  }
  const raw = s.depositType === 'fixed' ? Number(s.depositFixed) || 0 : Math.round((total * (Number(s.depositPercent) || 0)) / 100);
  const deposit = Math.min(total, Math.max(0, roundTo(raw, 100)));
  return {
    required: deposit > 0,
    deposit,
    balance: total - deposit,
    total,
    rule: s.depositType === 'fixed' ? `fijo:${s.depositFixed}` : `porcentaje:${s.depositPercent}`,
    methods: enabledMethods,
  };
}

const roundTo = (n, step) => Math.round(n / step) * step;

export function depositLabel(settings) {
  const s = normalizeSettings(settings);
  if (!s.depositRequired) return 'Sin anticipo';
  return s.depositType === 'fixed' ? 'Monto fijo' : `${s.depositPercent}% del total`;
}

/* ------------------------------ Tarjetas ------------------------------ */
export function luhnValid(num) {
  const digits = num.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

export function cardBrand(num) {
  const n = num.replace(/\D/g, '');
  if (/^4/.test(n)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(n)) return 'Mastercard';
  if (/^3[47]/.test(n)) return 'Amex';
  if (/^(36|38|30[0-5])/.test(n)) return 'Diners';
  return '';
}

export const formatCardNumber = (v) =>
  v.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ');

export const formatExpiry = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export function expiryValid(v) {
  const m = /^(\d{2})\/(\d{2})$/.exec(v);
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  return year > now.getFullYear() || (year === now.getFullYear() && month >= now.getMonth() + 1);
}

/** Estado legible de una reserva según su pago. */
export function bookingStatusInfo(b) {
  if (b.status === 'cancelled') {
    if (b.payment?.status === 'failed') return { label: 'Pago fallido', tone: 'busy' };
    if (b.payment?.status === 'expired') return { label: 'Pago no completado', tone: 'busy' };
    return { label: 'Cancelada', tone: 'busy' };
  }
  if (b.status === 'rejected') return { label: 'Pago rechazado', tone: 'busy' };
  if (b.status === 'pending') {
    if (b.payment?.status === 'processing') return { label: 'Pago en proceso', tone: 'warn' };
    return { label: 'Validando pago', tone: 'warn' };
  }
  return { label: 'Confirmada', tone: 'free' };
}
