/**
 * Pasarela simulada para pruebas locales. Reproduce los casos típicos de una pasarela real.
 *   4242 4242 4242 4242 → aprobada
 *   4000 0000 0000 0002 → rechazada por el banco
 *   4000 0000 0000 9995 → fondos insuficientes
 * Cualquier otra tarjeta válida (Luhn) → aprobada.
 */
import { cardBrand } from '../../utils/payments.js';

const DECLINES = {
  '4000000000000002': 'Tu banco rechazó la transacción. Prueba con otra tarjeta.',
  '4000000000009995': 'Fondos insuficientes. Prueba con otra tarjeta o paga por transferencia.',
};

export const id = 'mock';
export const usesOwnForm = true;

export async function pay({ card, amount }) {
  await new Promise((r) => setTimeout(r, 1400));
  const number = card.number.replace(/\D/g, '');
  if (DECLINES[number]) return { status: 'failed', message: DECLINES[number] };
  if (amount <= 0) return { status: 'failed', message: 'Monto inválido.' };
  return {
    status: 'approved',
    providerId: `mock_pi_${Date.now().toString(36)}`,
    brand: cardBrand(number) || 'Tarjeta',
    last4: number.slice(-4),
  };
}
