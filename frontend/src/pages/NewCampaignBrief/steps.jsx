import { useState } from 'react';
import { cn } from '@/lib/cn';
import {
  AUDIENCE_TYPES,
  COVERAGE_SCOPES,
  DURATIONS,
  INDIAN_STATES,
  MAX_BUDGET_INR,
  TRAFFIC_TYPES,
  UNIT_OPTIONS,
  QUOTE_CARDS,
  AGENCY_PREFS,
  FLEX_OPTIONS,
  getCitiesForStates,
  normalizeBudgetInr,
} from '@/features/advertiser/advertiserConstants';
import {
  deriveCampaignDuration,
  deriveCampaignDurationDays,
} from '@/features/advertiser/campaignMappers';
import { SelectWithOther } from '@/pages/OwnerRegister/widgets';
import {
  useRegister,
  AttachZone,
  Field,
  FieldError,
  FormSection,
  FormRow,
  StepHeader,
  MultiSelectDropdown,
  RadioCards,
  YesNoToggle,
  WarningBanner,
} from '@/features/register';

const TOTAL_STEPS = 2;

const attachIcon = (paths) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {paths}
  </svg>
);

function CityTagsInput({ serverError, onClearError }) {
  const { field, setField, selection } = useRegister();
  const [draftCity, setDraftCity] = useState('');
  const rawCities = field('f_targetCities');
  const cities = Array.isArray(rawCities) ? rawCities : [];
  const selectedStates = selection('targetStates');
  const suggestedCities = getCitiesForStates(selectedStates).filter(
    (c) => !cities.some((chosen) => chosen.toLowerCase() === c.toLowerCase()),
  );

  const commitCities = (raw) => {
    const incoming = String(raw || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (incoming.length === 0) return;
    const seen = new Set(cities.map((c) => c.toLowerCase()));
    const next = [...cities];
    for (const c of incoming) {
      if (!seen.has(c.toLowerCase())) {
        seen.add(c.toLowerCase());
        next.push(c);
      }
    }
    setField('f_targetCities', next);
    setDraftCity('');
    onClearError?.('f_targetCities');
  };

  const removeCity = (cityToRemove) => {
    setField(
      'f_targetCities',
      cities.filter((c) => c !== cityToRemove),
    );
    onClearError?.('f_targetCities');
  };

  return (
    <div className="form-group">
      <label htmlFor="f_targetCitiesSelect">
        Target Cities <span className="req">*</span>
      </label>
      <div style={{ display: 'grid', gap: 8 }}>
        <select
          id="f_targetCitiesSelect"
          aria-label="Select city from state"
          className={cn('form-control', serverError && cities.length === 0 && 'invalid')}
          value=""
          disabled={selectedStates.length === 0 || suggestedCities.length === 0}
          onChange={(e) => {
            if (e.target.value) commitCities(e.target.value);
          }}
        >
          <option value="">
            {selectedStates.length === 0
              ? 'Select state(s) above to browse cities'
              : suggestedCities.length === 0
                ? 'All suggested cities added'
                : 'Pick a city from selected state(s)'}
          </option>
          {suggestedCities.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>

        <div style={{ display: 'flex', gap: 8 }}>
          <input
            id="f_targetCitiesInput"
            aria-label="Target Cities"
            type="text"
            className={cn('form-control', serverError && 'invalid')}
            placeholder="Or type a custom city and press Enter"
            value={draftCity}
            onChange={(e) => setDraftCity(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ',') {
                e.preventDefault();
                commitCities(draftCity);
              }
            }}
            onBlur={() => {
              if (draftCity.trim()) commitCities(draftCity);
            }}
            aria-invalid={Boolean(serverError)}
          />
          <button type="button" className="btn-secondary" onClick={() => commitCities(draftCity)}>
            Add
          </button>
        </div>
      </div>
      {cities.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {cities.map((city) => (
            <span
              key={city}
              className="ms-chip"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {city}
              <button
                type="button"
                aria-label={`Remove ${city}`}
                onClick={() => removeCity(city)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  cursor: 'pointer',
                  padding: 0,
                  lineHeight: 1,
                }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <FieldError show={Boolean(serverError)} error={serverError} />
    </div>
  );
}

function BudgetValue({ name, id, label, placeholder, serverError, onClearError }) {
  const { field, setField } = useRegister();
  return (
    <>
      <input
        id={id}
        type="number"
        aria-label={label}
        aria-invalid={Boolean(serverError)}
        aria-describedby={serverError ? `${id}-error` : undefined}
        className={cn('form-control', serverError && 'invalid')}
        min="0"
        step="any"
        placeholder={placeholder}
        value={field(name)}
        onChange={(e) => {
          setField(name, e.target.value);
          onClearError?.(name);
        }}
      />
      {serverError && (
        <div id={`${id}-error`} className="field-error" role="alert">
          {serverError}
        </div>
      )}
    </>
  );
}

function BudgetUnit({ name, label, defaultUnit, onClearError }) {
  const { field, setField } = useRegister();
  const value = field(name) || defaultUnit;
  return (
    <select
      aria-label={label}
      className="form-control"
      value={value}
      onChange={(e) => {
        setField(name, e.target.value);
        onClearError?.(name);
      }}
    >
      {UNIT_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function CampaignStep1({
  serverErrors = {},
  onClearError,
  onSaveDraft,
  showDraftAction,
  submitting,
  statusNotice,
}) {
  const { field, setField, nextStep } = useRegister();
  const req = true;
  const startDate = field('f_startDate');
  const endDate = field('f_endDate');
  const durationDays = deriveCampaignDurationDays(startDate, endDate);

  const syncDuration = (nextStart, nextEnd) => {
    const derived = deriveCampaignDuration(nextStart, nextEnd);
    setField('f_duration', derived);
    onClearError?.('f_duration');
  };

  return (
    <div className="step-panel active">
      <StepHeader
        step={1}
        total={TOTAL_STEPS}
        heading="Project"
        headingEm="Details"
        sub="Tell agencies what you want to advertise."
      />

      {statusNotice && <WarningBanner style={{ marginBottom: 20 }}>{statusNotice}</WarningBanner>}

      <FormSection title="Requirement Overview">
        <Field
          name="f_projectTitle"
          label="Project Title"
          required
          placeholder="e.g., Diwali Season Billboard Campaign — Mumbai & Pune"
          onChange={() => onClearError?.('f_projectTitle')}
          aria-invalid={Boolean(serverErrors.f_projectTitle)}
        />
        <FieldError
          show={Boolean(serverErrors.f_projectTitle)}
          error={serverErrors.f_projectTitle}
        />

        <Field
          name="f_projectDesc"
          type="textarea"
          rows={5}
          label="Project Description"
          required={req}
          optional={!req}
          placeholder="Describe your advertising requirement — what you want to promote, the kind of media you're looking for (billboards, transit, digital screens, etc.), and any specific creative or placement preferences."
          hint="A clear, detailed brief helps agencies send more accurate and relevant quotations."
          onChange={() => onClearError?.('f_projectDesc')}
          aria-invalid={Boolean(serverErrors.f_projectDesc)}
        />
        <FieldError show={Boolean(serverErrors.f_projectDesc)} error={serverErrors.f_projectDesc} />
      </FormSection>

      <FormSection title="Audience & Reach">
        <FormRow>
          <div className="form-group">
            <label htmlFor="f_trafficType">
              Preferred Area Type{' '}
              {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <SelectWithOther
              id="f_trafficType"
              name="f_trafficType"
              otherName="f_trafficOther"
              options={TRAFFIC_TYPES}
              placeholder="Select"
              required={req}
              requiredMessage="Please select a preferred area type."
              otherRequiredMessage="Please describe the preferred area type."
              onChange={() => {
                onClearError?.('f_trafficType');
                onClearError?.('f_trafficOther');
              }}
            />
            <FieldError
              show={Boolean(serverErrors.f_trafficType)}
              error={serverErrors.f_trafficType}
            />
            <FieldError
              show={Boolean(serverErrors.f_trafficOther)}
              error={serverErrors.f_trafficOther}
            />
          </div>
          <div className="form-group">
            <label htmlFor="f_targetAudience">
              Audience Type{' '}
              {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <SelectWithOther
              id="f_targetAudience"
              name="f_targetAudience"
              otherName="f_targetAudienceOther"
              options={AUDIENCE_TYPES}
              placeholder="Select"
              required={req}
              requiredMessage="Please select an audience type."
              otherRequiredMessage="Please describe the audience type."
              onChange={() => {
                onClearError?.('f_targetAudience');
                onClearError?.('f_targetAudienceOther');
              }}
            />
            <FieldError
              show={Boolean(serverErrors.f_targetAudience)}
              error={serverErrors.f_targetAudience}
            />
            <FieldError
              show={Boolean(serverErrors.f_targetAudienceOther)}
              error={serverErrors.f_targetAudienceOther}
            />
          </div>
        </FormRow>

        <div className="form-group">
          <label>
            Coverage Scope{' '}
            {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
          </label>
          <div
            onClick={() => {
              onClearError?.('f_coverageScope');
              onClearError?.('targetStates');
              onClearError?.('f_targetCities');
            }}
          >
            <RadioCards
              name="f_coverageScope"
              options={COVERAGE_SCOPES}
              groupStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}
              cardStyle={{ flex: 1, minWidth: 140 }}
            />
          </div>
          <FieldError
            show={Boolean(serverErrors.f_coverageScope)}
            error={serverErrors.f_coverageScope}
          />
        </div>

        {(field('f_coverageScope') || 'CITY') === 'CITY' && (
          <>
            <div className="form-group">
              <label>
                State(s) <span className="opt">(optional)</span>
              </label>
              <MultiSelectDropdown
                group="targetStates"
                options={INDIAN_STATES}
                placeholder="Select state(s)"
              />
            </div>
            <CityTagsInput serverError={serverErrors.f_targetCities} onClearError={onClearError} />
          </>
        )}

        {field('f_coverageScope') === 'STATE' && (
          <div className="form-group">
            <label>
              Target State(s){' '}
              {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <MultiSelectDropdown
              group="targetStates"
              options={INDIAN_STATES}
              placeholder="Select target state(s)"
            />
            <FieldError
              show={Boolean(serverErrors.targetStates)}
              error={serverErrors.targetStates}
            />
          </div>
        )}

        {field('f_coverageScope') === 'PAN_INDIA' && (
          <div className="field-hint" style={{ marginBottom: 12 }}>
            Your campaign brief will be open to placements across India.
          </div>
        )}

        <Field
          name="f_targetAreaNote"
          label="Specific Area / Landmark"
          optional
          placeholder="e.g., Bandra, Andheri, NH-48 corridor"
          hint="Optional neighborhoods, highways, or landmarks for tighter agency proposals."
          onChange={() => onClearError?.('f_targetAreaNote')}
          aria-invalid={Boolean(serverErrors.f_targetAreaNote)}
        />
        <FieldError
          show={Boolean(serverErrors.f_targetAreaNote)}
          error={serverErrors.f_targetAreaNote}
        />
      </FormSection>

      <FormSection last title="Timeline">
        <FormRow>
          <div>
            <Field
              name="f_startDate"
              type="date"
              label="Expected Start Date"
              required={req}
              optional={!req}
              onChange={(e) => {
                onClearError?.('f_startDate');
                syncDuration(e.target.value, endDate);
              }}
              aria-invalid={Boolean(serverErrors.f_startDate)}
            />
            <FieldError show={Boolean(serverErrors.f_startDate)} error={serverErrors.f_startDate} />
          </div>
          <div>
            <Field
              name="f_endDate"
              type="date"
              label="Expected End Date"
              required={req}
              optional={!req}
              min={startDate || undefined}
              onChange={(e) => {
                onClearError?.('f_endDate');
                syncDuration(startDate, e.target.value);
              }}
              aria-invalid={Boolean(serverErrors.f_endDate)}
            />
            <FieldError show={Boolean(serverErrors.f_endDate)} error={serverErrors.f_endDate} />
          </div>
          <div>
            <Field
              name="f_duration"
              type="select"
              label="Project Duration"
              required={req}
              optional={!req}
              options={DURATIONS}
              disabled={durationDays !== null}
              hint={
                durationDays !== null
                  ? `Auto-filled from dates (${durationDays} day${durationDays === 1 ? '' : 's'})`
                  : 'Auto-filled when you pick start and end dates.'
              }
              onChange={() => onClearError?.('f_duration')}
              aria-invalid={Boolean(serverErrors.f_duration)}
            />
            <FieldError show={Boolean(serverErrors.f_duration)} error={serverErrors.f_duration} />
          </div>
        </FormRow>
      </FormSection>

      <div className="reg-nav campaign-wizard-nav">
        <span />
        <div className="campaign-wizard-actions">
          {showDraftAction && (
            <button type="button" className="btn-back" disabled={submitting} onClick={onSaveDraft}>
              {submitting ? 'Saving…' : 'Save as Draft'}
            </button>
          )}
          <button type="button" className="btn-next" disabled={submitting} onClick={nextStep}>
            Continue to Budget & Quotations
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

const formatInrAmount = (amount) =>
  `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(amount))}`;

function AgencyPreferencePills() {
  const { isSelected, toggleSelection, selection } = useRegister();

  const handleToggle = (value) => {
    const currentlySelected = selection('agencyPref');
    if (value === 'open') {
      if (!isSelected('agencyPref', 'open')) {
        for (const item of currentlySelected) {
          if (item !== 'open') toggleSelection('agencyPref', item);
        }
      }
      toggleSelection('agencyPref', 'open');
      return;
    }

    if (isSelected('agencyPref', 'open')) {
      toggleSelection('agencyPref', 'open');
    }
    toggleSelection('agencyPref', value);
  };

  return (
    <div className="pill-group">
      {AGENCY_PREFS.map((opt) => (
        <div
          key={opt.value}
          role="button"
          tabIndex={0}
          className={cn('toggle-pill', isSelected('agencyPref', opt.value) && 'selected')}
          onClick={() => handleToggle(opt.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleToggle(opt.value);
            }
          }}
        >
          <span className="pill-check">
            <svg
              width="9"
              height="9"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
          {opt.label}
        </div>
      ))}
    </div>
  );
}

export function CampaignStep2({
  serverErrors = {},
  onClearError,
  onSaveDraft,
  onSubmitPrimary,
  showDraftAction,
  primaryLabel,
  submitting,
  statusNotice,
}) {
  const { field, prevStep } = useRegister();
  const req = true;

  const minRaw = String(field('f_budgetMinValue') ?? '').trim();
  const maxRaw = String(field('f_budgetMaxValue') ?? '').trim();
  const minUnit = field('f_budgetMinUnit') || 'lakh';
  const maxUnit = field('f_budgetMaxUnit') || 'lakh';
  const minInr = normalizeBudgetInr(minRaw, minUnit);
  const maxInr = normalizeBudgetInr(maxRaw, maxUnit);
  const durationDays = deriveCampaignDurationDays(field('f_startDate'), field('f_endDate'));

  const inlineMinError =
    minRaw !== '' && (minInr === null || minInr > MAX_BUDGET_INR)
      ? 'Enter a valid minimum budget within the supported range.'
      : '';
  const inlineMaxError =
    maxRaw !== '' && (maxInr === null || maxInr > MAX_BUDGET_INR)
      ? 'Enter a valid maximum budget within the supported range.'
      : minInr !== null && maxInr !== null && maxInr < minInr
        ? 'Maximum budget must be greater than or equal to minimum budget.'
        : '';

  const showInrPreview = !inlineMinError && !inlineMaxError && (minInr !== null || maxInr !== null);
  const rangeText =
    minInr !== null && maxInr !== null
      ? `${formatInrAmount(minInr)} – ${formatInrAmount(maxInr)}`
      : minInr !== null
        ? `From ${formatInrAmount(minInr)}`
        : maxInr !== null
          ? `Up to ${formatInrAmount(maxInr)}`
          : '';
  const perDayText =
    durationDays && durationDays > 0 && showInrPreview
      ? minInr !== null && maxInr !== null
        ? `≈ ${formatInrAmount(minInr / durationDays)} – ${formatInrAmount(maxInr / durationDays)} / day`
        : minInr !== null
          ? `≈ ${formatInrAmount(minInr / durationDays)} / day`
          : `≈ up to ${formatInrAmount(maxInr / durationDays)} / day`
      : '';

  return (
    <div className="step-panel active">
      <StepHeader
        step={2}
        total={TOTAL_STEPS}
        heading="Budget &"
        headingEm="Quotations"
        sub="Set your budget range and agency preferences."
      />

      {statusNotice && <WarningBanner style={{ marginBottom: 20 }}>{statusNotice}</WarningBanner>}

      <FormSection title={<>Estimated Budget Range {req && <span className="req">*</span>}</>}>
        <FormRow>
          <div className="form-group">
            <label htmlFor="campaign-budget-min">
              Minimum Budget{' '}
              {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <div className="budget-input-group">
              <BudgetValue
                id="campaign-budget-min"
                name="f_budgetMinValue"
                label="Minimum Budget"
                placeholder="e.g., 50"
                serverError={serverErrors.f_budgetMinValue || inlineMinError}
                onClearError={onClearError}
              />
              <BudgetUnit
                name="f_budgetMinUnit"
                label="Minimum Budget Unit"
                defaultUnit="lakh"
                onClearError={onClearError}
              />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="campaign-budget-max">
              Maximum Budget{' '}
              {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <div className="budget-input-group">
              <BudgetValue
                id="campaign-budget-max"
                name="f_budgetMaxValue"
                label="Maximum Budget"
                placeholder="e.g., 5"
                serverError={serverErrors.f_budgetMaxValue || inlineMaxError}
                onClearError={onClearError}
              />
              <BudgetUnit
                name="f_budgetMaxUnit"
                label="Maximum Budget Unit"
                defaultUnit="lakh"
                onClearError={onClearError}
              />
            </div>
          </div>
        </FormRow>
        {showInrPreview && (
          <div className="field-hint" style={{ marginTop: 8 }} role="status">
            <strong>Normalized INR:</strong> {rangeText}
            {perDayText && (
              <span>
                {' '}
                · {perDayText} over {durationDays} day{durationDays === 1 ? '' : 's'}
              </span>
            )}
          </div>
        )}
      </FormSection>

      <FormSection title="Flexible Budget?">
        <div className="form-group" style={{ marginBottom: 0 }}>
          <YesNoToggle name="f_flexBudget" options={FLEX_OPTIONS} />
        </div>
      </FormSection>

      <FormSection
        title={<>Number of Quotations Required {req && <span className="req">*</span>}</>}
      >
        <RadioCards
          name="f_quoteCount"
          options={QUOTE_CARDS}
          groupStyle={{ flexDirection: 'row', flexWrap: 'wrap' }}
          cardStyle={{ flex: 1, minWidth: 140 }}
        />
        <FieldError show={Boolean(serverErrors.f_quoteCount)} error={serverErrors.f_quoteCount} />
      </FormSection>

      <FormSection
        title={<>Agency Preference {req && <span className="req">*</span>}</>}
        hint="select all that apply — Open to All clears specific filters"
      >
        <AgencyPreferencePills />
        <FieldError show={Boolean(serverErrors.agencyPref)} error={serverErrors.agencyPref} />
      </FormSection>

      <FormSection last title="Campaign Attachments">
        <div
          className="upload-section-title"
          style={{ display: 'flex', alignItems: 'center', gap: 8 }}
        >
          Brand &amp; Creative Assets
          <span className="badge-optional">Coming soon</span>
        </div>
        <div className="form-hint" style={{ marginBottom: 12 }}>
          Campaign asset uploads (images, brochures, brand guidelines, videos) will be enabled here
          shortly.
        </div>
        <div aria-disabled="true" style={{ opacity: 0.5, pointerEvents: 'none' }}>
          <div className="attach-grid">
            <AttachZone
              title="Images"
              sub="Product / brand photos"
              accept="image/*"
              icon={attachIcon(
                <>
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <polyline points="21 15 16 10 5 21" />
                </>,
              )}
            />
            <AttachZone
              title="Product Brochure"
              sub="PDF / JPG / PNG"
              accept=".pdf,.jpg,.jpeg,.png"
              multiple={false}
              icon={attachIcon(
                <>
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </>,
              )}
            />
            <AttachZone
              title="Brand Guidelines"
              sub="Logo usage, colors, fonts"
              accept=".pdf,.zip,image/*"
              icon={attachIcon(
                <>
                  <circle cx="13.5" cy="6.5" r=".5" />
                  <circle cx="17.5" cy="10.5" r=".5" />
                  <circle cx="8.5" cy="7.5" r=".5" />
                  <circle cx="6.5" cy="12.5" r=".5" />
                  <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
                </>,
              )}
            />
            <AttachZone
              title="Video Files"
              sub="Ad creatives, reels"
              accept="video/*"
              icon={attachIcon(
                <>
                  <polygon points="23 7 16 12 23 17 23 7" />
                  <rect x="1" y="5" width="15" height="14" rx="2" />
                </>,
              )}
            />
            <AttachZone
              title="Design Files"
              sub="PSD, AI, Figma exports"
              accept=".psd,.ai,.fig,.pdf,image/*"
              icon={attachIcon(
                <>
                  <rect x="3" y="3" width="7" height="7" />
                  <rect x="14" y="3" width="7" height="7" />
                  <rect x="14" y="14" width="7" height="7" />
                  <rect x="3" y="14" width="7" height="7" />
                </>,
              )}
            />
            <AttachZone
              title="Additional Documents"
              sub="Anything else relevant"
              icon={attachIcon(
                <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
              )}
            />
          </div>
        </div>
      </FormSection>

      <div className="reg-nav campaign-wizard-nav">
        <button type="button" className="btn-back" disabled={submitting} onClick={prevStep}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
          Back
        </button>
        <div className="campaign-wizard-actions">
          {showDraftAction && (
            <button type="button" className="btn-back" disabled={submitting} onClick={onSaveDraft}>
              {submitting ? 'Saving…' : 'Save as Draft'}
            </button>
          )}
          <button
            type="button"
            className="btn-next"
            disabled={submitting}
            onClick={onSubmitPrimary}
          >
            {submitting ? 'Saving…' : primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
