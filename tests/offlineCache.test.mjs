import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function loadTsModule(relativePath) {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
}

const cache = await import(await loadTsModule('../src/lib/offlineCache.ts'));

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
  };
}

const sampleSite = {
  id: 'site-1',
  name: 'Mimbalot Falls',
  slug: 'mimbalot-falls',
  category: 'Waterfall',
  description: 'Scenic waterfall.',
  address: 'Brgy. Buru-un, Iligan City',
  latitude: 8.179,
  longitude: 124.172,
  timezone: 'Asia/Manila',
  status: 'published',
  adult_fee: 50,
  child_fee: 25,
  pwd_discount_percent: 20,
  max_per_booking: 10,
  daily_capacity: 200,
  fee_information_confirmed: true,
  cancellation_cutoff_hours: 24,
  images: [],
  operating_hours: [],
  operating_exceptions: [],
  closures: [],
};

const sampleBooking = {
  booking_id: 'bk-1',
  booking_reference: 'ILG-2026-0001',
  visitor_name: 'Ana Cruz',
  visitor_email: 'ana@example.com',
  visitor_phone: '09170000001',
  visitor_count: 2,
  adult_count: 2,
  child_count: 0,
  pwd_count: 0,
  total_amount: 100,
  currency: 'PHP',
  payment_status: 'paid',
  payment_method: 'online',
  booking_status: 'confirmed',
  booking_source: 'online',
  site_id: 'site-1',
  site_name: 'Mimbalot Falls',
  slot_date: '2026-12-01',
  starts_at: '08:00:00',
  ends_at: '12:00:00',
  cancellation_cutoff_at: null,
  hold_expires_at: null,
  created_at: '2026-11-30T00:00:00Z',
};

const sampleTicket = {
  token: 'signed-opaque-qr-token-123',
  booking: {
    booking_id: 'bk-1',
    booking_reference: 'ILG-2026-0001',
    visitor_name: 'Ana Cruz',
    visitor_count: 2,
    total_amount: 100,
    currency: 'PHP',
    site_id: 'site-1',
    site_name: 'Mimbalot Falls',
    slot_date: '2026-12-01',
    starts_at: '08:00:00',
    ends_at: '12:00:00',
  },
};

test('sites cache returns fresh within TTL, stale after soft TTL, and expires after max stale window', () => {
  const storage = createMemoryStorage();
  const t0 = 1_700_000_000_000;
  assert.equal(cache.writeCachedSites('visitor', [sampleSite], storage, t0), true);

  const fresh = cache.readCachedSites('visitor', storage, t0 + 5 * 60_000);
  assert.equal(fresh?.sites.length, 1);
  assert.equal(fresh?.isStale, false);

  const stale = cache.readCachedSites('visitor', storage, t0 + cache.SITES_SOFT_TTL_MS + 1000);
  assert.equal(stale?.sites.length, 1);
  assert.equal(stale?.isStale, true);

  const expired = cache.readCachedSites('visitor', storage, t0 + cache.SITES_MAX_STALE_MS + 1000);
  assert.equal(expired, null);
});

test('caches confirmed QR tickets and purges cancelled or completed tickets', () => {
  const storage = createMemoryStorage();
  assert.equal(cache.saveCachedTicket('user-1', sampleBooking, sampleTicket, storage, '2026-11-30T01:00:00Z'), true);

  const found = cache.readCachedTicket('user-1', 'bk-1', storage);
  assert.equal(found?.ticket.token, 'signed-opaque-qr-token-123');
  assert.equal(found?.booking.booking_reference, 'ILG-2026-0001');

  // Cancelled booking must not be cached and should remove existing entry
  const cancelled = { ...sampleBooking, booking_status: 'cancelled' };
  assert.equal(cache.saveCachedTicket('user-1', cancelled, sampleTicket, storage), false);
  assert.equal(cache.readCachedTicket('user-1', 'bk-1', storage), null);
});

test('clearCachedTickets wipes all cached tickets for a signed-out user', () => {
  const storage = createMemoryStorage();
  cache.saveCachedTicket('user-2', sampleBooking, sampleTicket, storage);
  assert.equal(cache.listCachedTickets('user-2', storage).length, 1);
  cache.clearCachedTickets('user-2', storage);
  assert.equal(cache.listCachedTickets('user-2', storage).length, 0);
});
