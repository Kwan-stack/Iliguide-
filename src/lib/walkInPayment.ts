export type PaymentRow = { provider?: string | null; payment_application?: string | null; payment_status?: string | null } | null | undefined;

/** Label for how a walk-in paid. Falls back to bookings.payment_method when no payment row is readable (W20-G2). */
export function walkInPaymentLabel(payment: PaymentRow, bookingPaymentMethod: string | null | undefined, paid: boolean): string {
  if (payment?.provider === 'cash') return paid ? 'Paid with cash' : 'Cash';
  if (payment?.provider === 'manual' && payment.payment_application) {
    const app = payment.payment_application === 'gcash' ? 'GCash' : 'Maya';
    return `${paid ? 'Paid online through' : 'Online through'} ${app}`;
  }
  if (payment?.provider === 'onsite') return 'Paid onsite';
  if (bookingPaymentMethod === 'onsite') return paid ? 'Paid with cash' : 'Cash';
  if (bookingPaymentMethod === 'online') return paid ? 'Paid online (GCash or Maya)' : 'Online (GCash or Maya)';
  return 'Payment method not recorded';
}
