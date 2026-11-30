export function PageSkeleton({ label = 'Loading content…' }: { label?: string }) {
  return (
    <section className="section-wrap ili-skeleton-page" role="status" aria-live="polite" aria-label={label}>
      <div className="ili-skeleton ili-skeleton-eyebrow" />
      <div className="ili-skeleton ili-skeleton-title" />
      <div className="ili-skeleton-grid">
        <div className="ili-skeleton ili-skeleton-card" />
        <div className="ili-skeleton ili-skeleton-card" />
        <div className="ili-skeleton ili-skeleton-card" />
      </div>
    </section>
  );
}

export function SiteCardsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="site-grid" role="status" aria-live="polite" aria-label="Loading destinations">
      {Array.from({ length: count }, (_, idx) => (
        <div key={idx} className="site-card ili-skeleton-site-card" aria-hidden="true">
          <div className="ili-skeleton ili-skeleton-photo" />
          <div className="ili-skeleton-card-body">
            <div className="ili-skeleton ili-skeleton-line-sm" />
            <div className="ili-skeleton ili-skeleton-line-lg" />
            <div className="ili-skeleton ili-skeleton-line-md" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <section className="details-page section-wrap" role="status" aria-live="polite" aria-label="Loading destination details">
      <div className="ili-skeleton ili-skeleton-hero" />
      <div className="ili-skeleton-facts">
        <div className="ili-skeleton ili-skeleton-fact" />
        <div className="ili-skeleton ili-skeleton-fact" />
        <div className="ili-skeleton ili-skeleton-fact" />
        <div className="ili-skeleton ili-skeleton-fact" />
      </div>
    </section>
  );
}
