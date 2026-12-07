const manilaDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

export function dutyWindowStatus(startAt: string, endAt: string, now = Date.now()) {
  if (now < Date.parse(startAt)) return manilaDay(now) === manilaDay(Date.parse(startAt)) ? 'Scheduled Today' : 'Scheduled';
  if (now < Date.parse(endAt)) return 'On Duty';
  return 'Completed';
}

export type DutyLike = { status: string; shift_start_at: string; shift_end_at: string };

/** Earliest duty that has not started yet and was not cancelled (W14-7 / W20-G3 hint). */
export function nextUpcomingDuty<T extends DutyLike>(duties: T[], now = Date.now()): T | null {
  return duties
    .filter((duty) => duty.status !== 'cancelled' && Date.parse(duty.shift_start_at) > now)
    .sort((a, b) => Date.parse(a.shift_start_at) - Date.parse(b.shift_start_at))[0] ?? null;
}

/** Cancelled duties (for example after a site closure) that have not ended yet. */
export function cancelledUpcomingDuties<T extends DutyLike>(duties: T[], now = Date.now()): T[] {
  return duties.filter((duty) => duty.status === 'cancelled' && Date.parse(duty.shift_end_at) > now);
}
