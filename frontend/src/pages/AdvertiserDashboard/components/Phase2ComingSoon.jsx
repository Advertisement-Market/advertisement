export default function Phase2ComingSoon({ title, description, onNav }) {
  return (
    <div className="page active">
      <div className="page-header">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>
      <div className="adv-phase2-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: 17 }}>Coming in Phase 2</h3>
          <span className="adv-badge-soon">Soon</span>
        </div>
        <p style={{ fontSize: 13.5, color: 'var(--ink-muted)', margin: '0 0 18px', maxWidth: 580 }}>
          {description} In the meantime, you can manage your campaign briefs and shortlist live
          billboards across the marketplace.
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn-primary btn-sm" onClick={() => onNav('campaigns')}>
            Go to My Campaigns
          </button>
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={() => onNav('browse-dash')}
          >
            Browse &amp; Shortlist
          </button>
        </div>
      </div>
    </div>
  );
}
