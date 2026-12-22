import { cn } from '@/lib/cn';
import {
  AUDIENCE_TYPES,
  DURATIONS,
  TRAFFIC_TYPES,
  UNIT_OPTIONS,
  QUOTE_CARDS,
  AGENCY_PREFS,
  FLEX_OPTIONS,
} from '@/features/advertiser/advertiserConstants';
import {
  deriveCampaignDuration,
  deriveCampaignDurationDays,
} from '@/features/advertiser/campaignMappers';
import { SelectWithOther } from '@/pages/OwnerRegister/widgets';
import {
  useRegister,
  Field,
  FieldError,
  FormSection,
  FormRow,
  StepHeader,
  RadioCards,
  TogglePills,
  YesNoToggle,
  WarningBanner,
} from '@/features/register';

const TOTAL_STEPS = 2;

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
  const req = !showDraftAction;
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

      {statusNotice && (
        <WarningBanner style={{ marginBottom: 20 }}>{statusNotice}</WarningBanner>
      )}

      <FormSection title="Requirement Overview">
        <Field
          name="f_projectTitle"
          label="Project Title"
          required
          placeholder="e.g., Diwali Season Billboard Campaign — Mumbai & Pune"
          onChange={() => onClearError?.('f_projectTitle')}
          aria-invalid={Boolean(serverErrors.f_projectTitle)}
        />
        <FieldError show={Boolean(serverErrors.f_projectTitle)} error={serverErrors.f_projectTitle} />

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
              Preferred Area Type {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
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
              Audience Type {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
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

        <Field
          name="f_targetLocation"
          label="Target Location"
          required={req}
          optional={!req}
          placeholder="e.g., Mumbai, Pune, Bengaluru — or Pan India"
          hint="Cities, regions, or specific areas where you want your ad to be displayed."
          onChange={() => onClearError?.('f_targetLocation')}
          aria-invalid={Boolean(serverErrors.f_targetLocation)}
        />
        <FieldError
          show={Boolean(serverErrors.f_targetLocation)}
          error={serverErrors.f_targetLocation}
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
            <button
              type="button"
              className="btn-back"
              disabled={submitting}
              onClick={onSaveDraft}
            >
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
  const { prevStep } = useRegister();
  const req = !showDraftAction;

  return (
    <div className="step-panel active">
      <StepHeader
        step={2}
        total={TOTAL_STEPS}
        heading="Budget &"
        headingEm="Quotations"
        sub="Set your budget range and agency preferences."
      />

      {statusNotice && (
        <WarningBanner style={{ marginBottom: 20 }}>{statusNotice}</WarningBanner>
      )}

      <FormSection
        title={
          <>
            Estimated Budget Range {req && <span className="req">*</span>}
          </>
        }
      >
        <FormRow>
          <div className="form-group">
            <label htmlFor="campaign-budget-min">
              Minimum Budget {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <div className="budget-input-group">
              <BudgetValue
                id="campaign-budget-min"
                name="f_budgetMinValue"
                label="Minimum Budget"
                placeholder="e.g., 50"
                serverError={serverErrors.f_budgetMinValue}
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
              Maximum Budget {req ? <span className="req">*</span> : <span className="opt">(optional)</span>}
            </label>
            <div className="budget-input-group">
              <BudgetValue
                id="campaign-budget-max"
                name="f_budgetMaxValue"
                label="Maximum Budget"
                placeholder="e.g., 5"
                serverError={serverErrors.f_budgetMaxValue}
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
      </FormSection>

      <FormSection title="Flexible Budget?">
        <div className="form-group" style={{ marginBottom: 0 }}>
          <YesNoToggle name="f_flexBudget" options={FLEX_OPTIONS} />
        </div>
      </FormSection>

      <FormSection
        title={
          <>
            Number of Quotations Required {req && <span className="req">*</span>}
          </>
        }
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
        last
        title={
          <>
            Agency Preference {req && <span className="req">*</span>}
          </>
        }
        hint="select all that apply"
      >
        <TogglePills group="agencyPref" options={AGENCY_PREFS} />
        <FieldError show={Boolean(serverErrors.agencyPref)} error={serverErrors.agencyPref} />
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
            <button
              type="button"
              className="btn-back"
              disabled={submitting}
              onClick={onSaveDraft}
            >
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
