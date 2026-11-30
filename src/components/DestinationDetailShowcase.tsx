import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock3,
  Footprints,
  Image as ImageIcon,
  Info,
  MapPin,
  Users,
  Wallet,
} from 'lucide-react';
import type { Site } from '../lib/iliguide';
import { buildDestinationShowcase } from '../lib/mimbalotContent';
import { useDisplayPreferences } from './DisplayPreferencesContext';

export type DestinationFallbackPhoto = {
  src: string;
  author: string;
  source: string;
  license: string;
  licenseUrl: string;
};

type Props = {
  site: Site;
  visitDate: string;
  fallbackPhoto?: DestinationFallbackPhoto;
};

export function DestinationDetailShowcase({ site, visitDate, fallbackPhoto }: Props) {
  const { dataSaver } = useDisplayPreferences();
  const [revealHeroPhoto, setRevealHeroPhoto] = useState(false);
  const [revealGallery, setRevealGallery] = useState(false);

  useEffect(() => {
    setRevealHeroPhoto(false);
    setRevealGallery(false);
  }, [site.id]);

  const showcase = buildDestinationShowcase(site, null, visitDate);
  const coverImage = site.images.find((image) => image.image_role === 'cover') ?? site.images[0];
  const secondaryImages = site.images.filter((image) => image.id !== coverImage?.id).slice(0, 2);
  const heroSrc = coverImage?.public_url ?? fallbackPhoto?.src ?? '';
  const heroAlt = coverImage?.alt_text || site.name;
  const showHeroImage = Boolean(heroSrc) && (!dataSaver || revealHeroPhoto);

  const factIcon = (id: 'hours' | 'fee' | 'walkin' | 'occupancy') => {
    switch (id) {
      case 'hours':
        return <Clock3 size={18} aria-hidden="true" />;
      case 'fee':
        return <Wallet size={18} aria-hidden="true" />;
      case 'walkin':
        return <Footprints size={18} aria-hidden="true" />;
      case 'occupancy':
        return <Users size={18} aria-hidden="true" />;
    }
  };

  return (
    <>
      <header className={`dest-hero${showcase.isFeaturedWaterfall ? ' dest-hero--featured' : ''}`}>
        {showHeroImage ? (
          <img
            className="dest-hero-img"
            src={heroSrc}
            alt={heroAlt}
            loading="eager"
            decoding="async"
          />
        ) : (
          <div className="dest-hero-empty-bg" aria-hidden="true" />
        )}
        <div className="dest-hero-scrim" aria-hidden="true" />

        {Boolean(heroSrc) && dataSaver && !revealHeroPhoto && (
          <button
            type="button"
            className="dest-hero-saver-btn"
            onClick={() => setRevealHeroPhoto(true)}
          >
            <ImageIcon size={15} aria-hidden="true" />
            <span>Load photo (Data Saver)</span>
          </button>
        )}

        <div className="dest-hero-content">
          <div className="dest-hero-meta">
            <span className="dest-hero-location">
              <MapPin size={13} aria-hidden="true" />
              {showcase.locationTag}
            </span>
            <span className={`dest-hero-badge dest-hero-badge--${showcase.availabilityTone}`}>
              {showcase.availabilityLabel}
            </span>
          </div>
          <h1 className="dest-hero-title">{site.name}</h1>
          <p className="dest-hero-tagline">{showcase.tagline}</p>
        </div>
      </header>

      {secondaryImages.length > 0 && (
        !dataSaver || revealGallery ? (
          <div className="dest-secondary-gallery">
            {secondaryImages.map((image) => (
              <img
                key={image.id}
                src={image.public_url}
                alt={image.alt_text || site.name}
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
        ) : (
          <div className="data-saver-placeholder" style={{ minHeight: '88px', marginBottom: '14px' }}>
            <small>
              {secondaryImages.length} additional photo{secondaryImages.length === 1 ? '' : 's'} paused in Data Saver mode.
            </small>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setRevealGallery(true)}>
              <ImageIcon size={14} aria-hidden="true" /> Load gallery photos
            </button>
          </div>
        )
      )}

      {!coverImage && fallbackPhoto && showHeroImage && (
        <small className="destination-photo-credit">
          Photo:{' '}
          <a href={fallbackPhoto.source} target="_blank" rel="noopener noreferrer">
            {fallbackPhoto.author}
          </a>{' '}
          ·{' '}
          <a href={fallbackPhoto.licenseUrl} target="_blank" rel="noopener noreferrer">
            {fallbackPhoto.license}
          </a>
        </small>
      )}

      <section className="dest-quick-facts" aria-label="Quick facts">
        {showcase.quickFacts.map((fact) => (
          <article className="dest-fact-card" key={fact.id}>
            <span className="dest-fact-icon">{factIcon(fact.id)}</span>
            <div className="dest-fact-body">
              <small>{fact.label}</small>
              <strong>{fact.value}</strong>
              <span>{fact.detail}</span>
            </div>
          </article>
        ))}
      </section>

      <section className="dest-highlights" aria-label="Destination highlights">
        <h3>Highlights &amp; amenities</h3>
        <ul className="dest-highlights-list">
          {showcase.highlights.map((item) => (
            <li key={item}>
              <Check size={14} aria-hidden="true" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      <aside
        className={`dest-advisory-callout${showcase.advisory.tone === 'warning' ? ' dest-advisory-callout--warning' : ''}`}
        role={showcase.advisory.tone === 'warning' ? 'alert' : 'note'}
      >
        {showcase.advisory.tone === 'warning' ? (
          <AlertTriangle size={18} aria-hidden="true" />
        ) : (
          <Info size={18} aria-hidden="true" />
        )}
        <div>
          <b>{showcase.advisory.title}</b>
          <p>{showcase.advisory.message}</p>
        </div>
      </aside>
    </>
  );
}
