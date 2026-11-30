import type { Booking, Site, Ticket } from './iliguide';

export type CachedSitesPayload = {
  version: 1;
  savedAt: number;
  sites: Site[];
};

export type CachedTicketRecord = {
  booking: Booking;
  ticket: Ticket;
  cachedAt: string;
};

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const SITES_CACHE_PREFIX = 'iliguide.cache.sites.v1.';
const TICKETS_CACHE_PREFIX = 'iliguide.cache.tickets.v1.';

export const SITES_SOFT_TTL_MS = 15 * 60 * 1000; // 15 minutes fresh window
export const SITES_MAX_STALE_MS = 24 * 60 * 60 * 1000; // 24 hours offline fallback
const MAX_CACHED_TICKETS_PER_USER = 8;

function sitesCacheKey(scope: string): string {
  return `${SITES_CACHE_PREFIX}${scope}`;
}

function ticketsCacheKey(userId: string): string {
  return `${TICKETS_CACHE_PREFIX}${userId}`;
}

export function readCachedSites(
  scope: string,
  storage?: StorageLike | null,
  nowMs = Date.now(),
): { sites: Site[]; isStale: boolean; savedAt: number } | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(sitesCacheKey(scope));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSitesPayload>;
    if (parsed.version !== 1 || !Array.isArray(parsed.sites) || typeof parsed.savedAt !== 'number') {
      return null;
    }
    const age = nowMs - parsed.savedAt;
    if (age < 0 || age > SITES_MAX_STALE_MS) return null;
    return {
      sites: parsed.sites as Site[],
      isStale: age > SITES_SOFT_TTL_MS,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

export function writeCachedSites(
  scope: string,
  sites: Site[],
  storage?: StorageLike | null,
  nowMs = Date.now(),
): boolean {
  if (!storage || !Array.isArray(sites)) return false;
  const payload: CachedSitesPayload = {
    version: 1,
    savedAt: nowMs,
    sites,
  };
  try {
    storage.setItem(sitesCacheKey(scope), JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function isCacheableTicketBooking(booking: Pick<Booking, 'booking_status'>): boolean {
  return booking.booking_status === 'confirmed';
}

export function listCachedTickets(
  userId: string | null | undefined,
  storage?: StorageLike | null,
): CachedTicketRecord[] {
  if (!userId || !storage) return [];
  try {
    const raw = storage.getItem(ticketsCacheKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is CachedTicketRecord =>
      Boolean(
        entry
        && typeof entry === 'object'
        && (entry as CachedTicketRecord).booking?.booking_id
        && (entry as CachedTicketRecord).ticket?.token
        && typeof (entry as CachedTicketRecord).cachedAt === 'string',
      ),
    );
  } catch {
    return [];
  }
}

export function readCachedTicket(
  userId: string | null | undefined,
  bookingId: string,
  storage?: StorageLike | null,
): CachedTicketRecord | null {
  if (!bookingId) return null;
  return listCachedTickets(userId, storage).find((item) => item.booking.booking_id === bookingId) ?? null;
}

export function saveCachedTicket(
  userId: string | null | undefined,
  booking: Booking,
  ticket: Ticket,
  storage?: StorageLike | null,
  nowIso = new Date().toISOString(),
): boolean {
  if (!userId || !storage || !ticket?.token || !booking?.booking_id) return false;
  if (!isCacheableTicketBooking(booking)) {
    removeCachedTicket(userId, booking.booking_id, storage);
    return false;
  }
  const existing = listCachedTickets(userId, storage).filter(
    (entry) => entry.booking.booking_id !== booking.booking_id,
  );
  const next: CachedTicketRecord[] = [
    { booking, ticket, cachedAt: nowIso },
    ...existing,
  ].slice(0, MAX_CACHED_TICKETS_PER_USER);

  try {
    storage.setItem(ticketsCacheKey(userId), JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

export function removeCachedTicket(
  userId: string | null | undefined,
  bookingId: string,
  storage?: StorageLike | null,
): void {
  if (!userId || !storage || !bookingId) return;
  try {
    const remaining = listCachedTickets(userId, storage).filter(
      (entry) => entry.booking.booking_id !== bookingId,
    );
    if (remaining.length) {
      storage.setItem(ticketsCacheKey(userId), JSON.stringify(remaining));
    } else {
      storage.removeItem(ticketsCacheKey(userId));
    }
  } catch {
    // Ignore storage errors.
  }
}

export function clearCachedTickets(
  userId: string | null | undefined,
  storage?: StorageLike | null,
): void {
  if (!userId || !storage) return;
  try {
    storage.removeItem(ticketsCacheKey(userId));
  } catch {
    // Ignore storage errors.
  }
}
