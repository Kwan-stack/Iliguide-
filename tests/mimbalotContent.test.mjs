import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

async function loadTsModule(relativePath, replacements = {}) {
  let source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
  for (const [from, to] of Object.entries(replacements)) {
    source = source.replaceAll(from, to);
  }
  const compiled = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  return `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
}

const formatHelpersUrl = await loadTsModule('../src/lib/formatHelpers.ts');
const capacityUrl = await loadTsModule('../src/lib/capacity.ts');
const iliguideStubUrl = `data:text/javascript;base64,${Buffer.from(
  `export { money, timeLabel } from '${formatHelpersUrl}';`,
).toString('base64')}`;

const mimbalot = await import(
  await loadTsModule('../src/lib/mimbalotContent.ts', {
    "from './capacity'": `from '${capacityUrl}'`,
    "from './iliguide'": `from '${iliguideStubUrl}'`,
  }),
);

const mimbalotSite = {
  id: 'site-mimbalot',
  name: 'Mimbalot Falls',
  slug: 'mimbalot-falls',
  category: 'Waterfall',
  description: 'A scenic multi-tiered waterfall in Buru-un.',
  address: 'Brgy. Buru-un, Iligan City',
  latitude: 8.179,
  longitude: 124.172,
  timezone: 'Asia/Manila',
  status: 'published',
  adult_fee: 50,
  child_fee: 25,
  pwd_discount_percent: 20,
  max_per_booking: 12,
  daily_capacity: 250,
  fee_information_confirmed: true,
  cancellation_cutoff_hours: 24,
  images: [],
  operating_hours: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    opens_at: '07:00:00',
    closes_at: '17:00:00',
    is_closed: false,
  })),
  operating_exceptions: [],
  closures: [],
};

test('buildDestinationShowcase creates 4 scannable quick facts, highlights, and advisory for Mimbalot Falls', () => {
  const showcase = mimbalot.buildDestinationShowcase(
    mimbalotSite,
    {
      site_id: 'site-mimbalot',
      current_visitor_count: 60,
      arrivals_today: 85,
      departures_today: 25,
      last_recorded_at: null,
      calculated_at: '2026-11-30T08:00:00Z',
      approved_visitor_limit: 200,
      capacity_estimate: 200,
      near_threshold_percent: 70,
      almost_threshold_percent: 85,
      critical_threshold_percent: 95,
    },
    '2026-11-30',
  );

  assert.equal(showcase.isFeaturedWaterfall, true);
  assert.equal(showcase.quickFacts.length, 4);
  assert.deepEqual(
    showcase.quickFacts.map((f) => f.id),
    ['hours', 'fee', 'walkin', 'occupancy'],
  );
  assert.match(showcase.quickFacts[0].value, /7:00/);
  assert.match(showcase.quickFacts[1].value, /50/);
  assert.equal(showcase.quickFacts[3].value, '60 / 200');
  assert.ok(showcase.highlights.length >= 4);
  assert.equal(showcase.advisory.tone, 'info');
});

test('buildDestinationShowcase never presents an estimate as a visitor limit (W16-G1, W16-G2)', () => {
  const showcase = mimbalot.buildDestinationShowcase(
    { ...mimbalotSite, daily_capacity: 8 },
    {
      site_id: 'site-mimbalot', current_visitor_count: 3, arrivals_today: 4, departures_today: 1,
      last_recorded_at: null, calculated_at: '2026-11-30T08:00:00Z',
      approved_visitor_limit: null, capacity_estimate: 80,
      near_threshold_percent: 70, almost_threshold_percent: 85, critical_threshold_percent: 95,
    },
    '2026-11-30',
  );
  const fact = showcase.quickFacts.find((item) => item.id === 'occupancy');
  assert.equal(fact.value, '3 onsite');
  assert.equal(fact.detail, 'No approved limit set');
  assert.ok(!JSON.stringify(showcase.quickFacts).includes('Daily limit'));
});
test('buildDestinationShowcase surfaces active weather closure as warning advisory', () => {
  const closedSite = {
    ...mimbalotSite,
    closures: [
      {
        starts_on: '2026-11-30',
        ends_on: '2026-12-01',
        starts_at: null,
        ends_at: null,
        reason: 'Heavy rainfall river surge',
      },
    ],
  };
  const showcase = mimbalot.buildDestinationShowcase(closedSite, null, '2026-11-30');
  assert.equal(showcase.advisory.tone, 'warning');
  assert.match(showcase.advisory.message, /Heavy rainfall river surge/);
  assert.equal(showcase.availabilityTone, 'closed');
});
