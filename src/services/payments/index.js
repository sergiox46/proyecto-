/** Elige la pasarela de tarjeta según VITE_PAYMENT_PROVIDER. */
import { PAYMENTS } from '../../config.js';
import * as mock from './mockProvider.js';

let providerPromise;
export function getCardProvider() {
  if (!providerPromise) {
    providerPromise = PAYMENTS.provider === 'stripe' ? import('./stripeProvider.js') : Promise.resolve(mock);
  }
  return providerPromise;
}

export const isMockPayments = PAYMENTS.provider !== 'stripe';
