export type PwdReview = { status: string; reason: string | null };
export type PwdReviewNotice = { tone: 'pending' | 'rejected' | 'verified'; text: string } | null;

/** Plain-language PWD ID status for the visitor (W22-G2). Rejection wins over pending, pending over verified. */
export function pwdReviewNotice(reviews: PwdReview[] | null | undefined): PwdReviewNotice {
  const rows = reviews ?? [];
  if (!rows.length) return null;
  const rejected = rows.filter((row) => row.status === 'rejected');
  if (rejected.length) {
    const reasons = [...new Set(rejected.map((row) => (row.reason ?? '').trim()).filter(Boolean))];
    const count = rejected.length === 1 ? 'A PWD ID was' : `${rejected.length} PWD IDs were`;
    return { tone: 'rejected', text: `${count} not accepted, so the PWD discount does not apply to ${rejected.length === 1 ? 'it' : 'them'}.${reasons.length ? ` Reason: ${reasons.join('; ')}.` : ''} The amount due includes the full fee.` };
  }
  const pending = rows.filter((row) => row.status === 'pending_verification').length;
  if (pending) return { tone: 'pending', text: `${pending === 1 ? 'A PWD ID is' : `${pending} PWD IDs are`} waiting for review. Bring the original ID to the gatekeeper.` };
  return { tone: 'verified', text: rows.length === 1 ? 'Your PWD ID was verified.' : 'All PWD IDs were verified.' };
}
