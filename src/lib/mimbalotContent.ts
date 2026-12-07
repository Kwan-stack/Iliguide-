import { capacityStatus, NO_APPROVED_LIMIT_TEXT, operatingStatus } from './capacity';
import { money, timeLabel, type LiveOccupancy, type Site } from './iliguide';

/**
 * LOCAL IMAGE SWAP SLOT — MIMBALOT FALLS
 * ---------------------------------------------------------------------------
 * Replace the path below with your compressed local WebP photo once placed in
 * `public/falls/` (for example: '/falls/mimbalot-falls.webp').
 * Keep images compressed (< 180 KB, 1280×720 or 1200×900) for fast 4G loading.
 */
export const MIMBALOT_LOCAL_PHOTO_PATH = '/falls/mimbalot-falls.webp';
export const MIMBALOT_HERO_CAROUSEL_PATH = '/carousel/carousel3.webp';

export type DestinationQuickFact = {
  id: 'hours' | 'fee' | 'walkin' | 'occupancy';
  label: string;
  value: string;
  detail: string;
};

export type DestinationAdvisory = {
  tone: 'warning' | 'info';
  title: string;
  message: string;
};

export type DestinationShowcase = {
  isFeaturedWaterfall: boolean;
  tagline: string;
  locationTag: string;
  availabilityLabel: string;
  availabilityTone: 'open' | 'moderate' | 'warning' | 'closed';
  quickFacts: DestinationQuickFact[];
  highlights: string[];
  advisory: DestinationAdvisory;
  summaryIntro: string;
};

type SiteHighlightProfile = {
  tagline: string;
  locationTag: string;
  walkInRule: string;
  walkInDetail: string;
  highlights: string[];
  safetyTitle: string;
  safetyNote: string;
};

const DESTINATION_PROFILES: Record<string, SiteHighlightProfile> = {
  'mimbalot-falls': {
    tagline: 'Cascading emerald falls framed by lush canyon palms and accessible poolside cottages.',
    locationTag: 'Brgy. Buru-un · Iligan City',
    walkInRule: 'Walk-ins welcome',
    walkInDetail: 'Subject to live capacity & gate registration',
    highlights: [
      'Multi-tier cascades',
      'Easy flat access trail',
      'Shaded picnic cottages',
      'Family-friendly lagoon',
      'Restrooms & changing area',
    ],
    safetyTitle: 'Trail & weather advisory',
    safetyNote: 'Rocks around the waterfall basin stay slick even on sunny days. Wear non-slip footwear and heed gatekeeper advisories during heavy highland rainfall.',
  },
  'tinago-falls': {
    tagline: 'Hidden 240-foot gorge waterfall pouring into a deep turquoise canyon lagoon.',
    locationTag: 'Brgy. Ditucalan · Iligan City',
    walkInRule: 'Reservation recommended',
    walkInDetail: 'Walk-ins admitted only while daily capacity permits',
    highlights: [
      'Iconic 240-ft curtain cascade',
      'Scenic stone staircase trail',
      'Bamboo raft lagoon zone',
      'Life vest rental on-site',
      'Viewing deck & photo stops',
    ],
    safetyTitle: 'Stairway & water safety',
    safetyNote: 'Expect ~500 winding concrete steps down into the gorge. Life vests are required in deep lagoon zones and access closes quickly during sudden upstream rain.',
  },
  'timoga-cold-springs': {
    tagline: 'Naturally chilled spring-fed swimming pools fed continuously by mountain aquifers.',
    locationTag: 'Brgy. Timoga · Iligan City',
    walkInRule: 'Walk-ins & bookings',
    walkInDetail: 'Peak weekends fill early; reserve ahead',
    highlights: [
      'Free-flowing cold spring water',
      'Family & kiddie pool zones',
      'Open-air cottages & tables',
      'Roadside highway access',
      'Onsite food stalls nearby',
    ],
    safetyTitle: 'Poolside & peak-hour advisory',
    safetyNote: 'Spring water remains brisk year-round. Supervise children near deep pool edges and check live occupancy before heading out on weekends.',
  },
  'sikyop-agri-tourism-adventure': {
    tagline: 'Highland eco-adventure featuring an underground river cave and verdant Rogongon trails.',
    locationTag: 'Brgy. Rogongon · Iligan City',
    walkInRule: 'Guided slots required',
    walkInDetail: 'Pre-booking recommended for cave briefings',
    highlights: [
      'Underground river cave trek',
      'Guided eco-adventure trail',
      'Highland agricultural views',
      'Safety helmet & briefing',
      'Community-run eco-tourism',
    ],
    safetyTitle: 'Cave & highland weather advisory',
    safetyNote: 'Highland weather changes rapidly. Underground cave entries pause automatically during heavy rain or elevated river water levels.',
  },
  'maria-cristina-falls': {
    tagline: 'Iligan’s landmark twin-cascade waterfall towering over the Agus River gorge.',
    locationTag: 'Brgy. Maria Cristina · Iligan City',
    walkInRule: 'Scheduled viewing',
    walkInDetail: 'Verify viewing deck access & spillway schedule',
    highlights: [
      'Iconic 320-ft twin cascades',
      'Agus River viewing deck',
      'Nature park grounds',
      'Hydroelectric heritage site',
    ],
    safetyTitle: 'Viewing deck advisory',
    safetyNote: 'Stay within designated viewing deck barriers and follow facility security guidelines during scheduled water releases.',
  },
};

const DEFAULT_PROFILE: SiteHighlightProfile = {
  tagline: 'Managed local eco-tourism destination with live capacity tracking in Iligan City.',
  locationTag: 'Iligan City, Northern Mindanao',
  walkInRule: 'Subject to capacity',
  walkInDetail: 'Gatekeepers verify live site limits on arrival',
  highlights: [
    'Verified City Tourism listing',
    'Live occupancy tracking',
    'QR e-ticket gate check-in',
    'Managed visitor capacity',
  ],
  safetyTitle: 'Weather & visitor advisory',
  safetyNote: 'Check active destination updates before departing. Heavy rainfall or high occupancy may trigger temporary entry pauses.',
};

export function summarizeOperatingHours(site: Pick<Site, 'operating_hours'>): { value: string; detail: string } {
  const openDays = (site.operating_hours ?? []).filter((h) => !h.is_closed && h.opens_at && h.closes_at);
  if (!openDays.length) {
    return { value: 'Schedule TBA', detail: 'Check with destination management' };
  }
  const uniqueTimes = new Set(openDays.map((h) => `${h.opens_at}-${h.closes_at}`));
  const sorted = [...openDays].sort((a, b) => a.weekday - b.weekday);
  const first = sorted[0];
  if (uniqueTimes.size === 1) {
    return {
      value: `${timeLabel(first.opens_at!)} – ${timeLabel(first.closes_at!)}`,
      detail: openDays.length === 7 ? 'Open daily' : `Open ${openDays.length} days / week`,
    };
  }
  return {
    value: `${timeLabel(first.opens_at!)} – ${timeLabel(first.closes_at!)}`,
    detail: `Varies across ${openDays.length} open days`,
  };
}

export function buildDestinationShowcase(
  site: Site,
  occupancy: LiveOccupancy | null | undefined,
  visitDate: string,
): DestinationShowcase {
  const profile = DESTINATION_PROFILES[site.slug] ?? DEFAULT_PROFILE;
  const hours = summarizeOperatingHours(site);
  const opStatus = operatingStatus(site);
  const activeClosure = (site.closures ?? []).find(
    (closure) => visitDate >= closure.starts_on && visitDate <= closure.ends_on,
  );

  const cap = occupancy ? capacityStatus(occupancy) : null;
  let availabilityLabel = site.status === 'temporarily_closed' ? 'Temporarily closed' : opStatus;
  let availabilityTone: DestinationShowcase['availabilityTone'] = site.status === 'temporarily_closed' || activeClosure
    ? 'closed'
    : opStatus.toLowerCase().includes('closed')
      ? 'closed'
      : 'open';

  let occupancyValue = 'Live feed ready';
  let occupancyDetail = 'Tracked by on-duty gatekeepers';

  if (occupancy && cap) {
    if (cap.basis === 'estimate') {
      // An estimate is not an approved visitor limit (W16-G1, W16-G2): show the count only.
      occupancyValue = `${occupancy.current_visitor_count.toLocaleString()} onsite`;
      occupancyDetail = NO_APPROVED_LIMIT_TEXT;
    } else if (cap.limit != null && cap.percent != null) {
      occupancyValue = `${occupancy.current_visitor_count.toLocaleString()} / ${cap.limit.toLocaleString()}`;
      occupancyDetail = `${cap.label} (${Math.round(cap.percent)}% full)`;
      if (availabilityTone !== 'closed') {
        if (cap.level === 'critical' || cap.level === 'almost') {
          availabilityLabel = cap.label;
          availabilityTone = 'warning';
        } else if (cap.level === 'near') {
          availabilityLabel = `${cap.label} · ${Math.round(cap.percent)}%`;
          availabilityTone = 'moderate';
        } else {
          availabilityLabel = `Open · ${Math.max(0, cap.limit - occupancy.current_visitor_count)} spaces`;
          availabilityTone = 'open';
        }
      }
    } else {
      occupancyValue = `${occupancy.current_visitor_count.toLocaleString()} onsite`;
      occupancyDetail = `${occupancy.arrivals_today} check-ins today`;
    }
  }

  const feeValue = site.fee_information_confirmed
    ? site.adult_fee > 0
      ? money(site.adult_fee)
      : 'Free entry'
    : 'Pending fee update';
  const feeDetail = site.fee_information_confirmed
    ? `Child ${money(site.child_fee)}${site.pwd_discount_percent > 0 ? ` · ${site.pwd_discount_percent}% PWD off` : ''}`
    : 'Confirmed by site management before booking';

  const advisory: DestinationAdvisory = activeClosure
    ? {
        tone: 'warning',
        title: 'Active closure / weather advisory',
        message: `${activeClosure.reason} (${activeClosure.starts_on}${activeClosure.ends_on !== activeClosure.starts_on ? ` to ${activeClosure.ends_on}` : ''}).`,
      }
    : {
        tone: 'info',
        title: profile.safetyTitle,
        message: profile.safetyNote,
      };

  const cleanDescription = (site.description || '').trim();
  const summaryIntro = cleanDescription.length > 260
    ? `${cleanDescription.slice(0, 257).trimEnd()}…`
    : cleanDescription || profile.tagline;

  return {
    isFeaturedWaterfall: site.slug === 'mimbalot-falls',
    tagline: profile.tagline,
    locationTag: site.address?.trim() || profile.locationTag,
    availabilityLabel,
    availabilityTone,
    quickFacts: [
      { id: 'hours', label: 'Operating Hours', value: hours.value, detail: hours.detail },
      { id: 'fee', label: 'Entrance Fee', value: feeValue, detail: feeDetail },
      { id: 'walkin', label: 'Walk-in Rules', value: profile.walkInRule, detail: profile.walkInDetail },
      { id: 'occupancy', label: 'Current Occupancy', value: occupancyValue, detail: occupancyDetail },
    ],
    highlights: profile.highlights,
    advisory,
    summaryIntro,
  };
}
