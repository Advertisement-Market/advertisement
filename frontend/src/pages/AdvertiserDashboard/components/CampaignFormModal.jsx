import { useEffect, useRef, useState } from 'react';
import {
  AGENCY_PREFS,
  DURATIONS,
  MAX_BUDGET_INR,
  QUOTE_CARDS,
  UNIT_OPTIONS,
  normalizeBudgetInr,
} from '@/features/advertiser/advertiserConstants';
import { apiErrorMessage } from '@/lib/apiClient';

const EMPTY_FORM = {
  title: '',
  description: '',
  targetAudience: '',
  targetLocation: '',
  startDate: '',
  endDate: '',
  duration: '',
  budgetMinValue: '',
  budgetMinUnit: 'lakh',
  budgetMaxValue: '',
  budgetMaxUnit: 'lakh',
  flexibleBudget: false,
  quotationsRequired: '',
  agencyPreferences: [],
};

function toFormState(brief) {
  if (!brief) return { ...EMPTY_FORM };
  return {
    title: brief.title || '',
    description: brief.description || '',
    targetAudience: brief.targetAudience || '',
    targetLocation: brief.targetLocation || '',
    startDate: brief.startDate || '',
    endDate: brief.endDate || '',
    duration: brief.duration || '',
    budgetMinValue:
      brief.budgetMinValue !== null && brief.budgetMinValue !== undefined
        ? String(brief.budgetMinValue)
        : '',
    budgetMinUnit: brief.budgetMinUnit || 'lakh',
    budgetMaxValue:
      brief.budgetMaxValue !== null && brief.budgetMaxValue !== undefined
        ? String(brief.budgetMaxValue)
        : '',
    budgetMaxUnit: brief.budgetMaxUnit || 'lakh',
    flexibleBudget: Boolean(brief.flexibleBudget),
    quotationsRequired: brief.quotationsRequired || '',
    agencyPreferences: Array.isArray(brief.agencyPreferences) ? [...brief.agencyPreferences] : [],
  };
}

function validateForm(form, strict) {
  const errors = {};
  if (!form.title.trim()) {
    errors.title = 'Project title is required.';
  } else if (form.title.trim().length > 200) {
    errors.title = 'Project title must be 200 characters or fewer.';
  }

  if (strict) {
    if (!form.description.trim()) errors.description = 'Project description is required.';
    if (!form.targetAudience.trim()) errors.targetAudience = 'Target audience is required.';
    if (!form.targetLocation.trim()) errors.targetLocation = 'Target location is required.';
    if (!form.startDate) errors.startDate = 'Start date is required.';
    if (!form.endDate) errors.endDate = 'End date is required.';
    if (!form.duration) errors.duration = 'Duration is required.';
    if (form.budgetMinValue === '') errors.budgetMinValue = 'Minimum budget is required.';
    if (form.budgetMaxValue === '') errors.budgetMaxValue = 'Maximum budget is required.';
    if (!form.quotationsRequired) errors.quotationsRequired = 'Select number of quotations.';
    if (form.agencyPreferences.length === 0) {
      errors.agencyPreferences = 'Select at least one agency preference.';
    }
  }

  if (form.startDate && form.endDate && form.endDate < form.startDate) {
    errors.endDate = 'End date must be on or after start date.';
  }

  const minInr = normalizeBudgetInr(form.budgetMinValue, form.budgetMinUnit);
  const maxInr = normalizeBudgetInr(form.budgetMaxValue, form.budgetMaxUnit);

  if (form.budgetMinValue !== '' && (minInr === null || minInr > MAX_BUDGET_INR)) {
    errors.budgetMinValue = 'Enter a valid minimum budget within supported range.';
  }
  if (form.budgetMaxValue !== '' && (maxInr === null || maxInr > MAX_BUDGET_INR)) {
    errors.budgetMaxValue = 'Enter a valid maximum budget within supported range.';
  }
  if (minInr !== null && maxInr !== null && maxInr < minInr) {
    errors.budgetMaxValue = 'Maximum budget must be greater than or equal to minimum budget.';
  }

  return errors;
}

export default function CampaignFormModal({
  open,
  mode = 'create',
  initialBrief = null,
  onClose,
  onSubmit,
  onConflict,
}) {
  const [form, setForm] = useState(() => toFormState(initialBrief));
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef(null);
  const titleInputRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    triggerRef.current = document.activeElement;
    setForm(toFormState(initialBrief));
    setFieldErrors({});
    setFormError('');
    const focusTimer = setTimeout(() => titleInputRef.current?.focus(), 0);
    return () => {
      clearTimeout(focusTimer);
      triggerRef.current?.focus?.();
    };
  }, [open, initialBrief]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, saving]);

  if (!open) return null;

  const isEdit = mode === 'edit' && Boolean(initialBrief);
  const isDraftEdit = isEdit && initialBrief.status === 'DRAFT';
  const isScheduledEdit = isEdit && initialBrief.status === 'SCHEDULED';
  const showSaveDraft = !isEdit || isDraftEdit;

  const setField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const togglePref = (pref) => {
    setForm((prev) => {
      const exists = prev.agencyPreferences.includes(pref);
      const nextPrefs = exists
        ? prev.agencyPreferences.filter((p) => p !== pref)
        : [...prev.agencyPreferences, pref];
      return { ...prev, agencyPreferences: nextPrefs };
    });
    setFieldErrors((prev) => {
      if (!prev.agencyPreferences) return prev;
      const next = { ...prev };
      delete next.agencyPreferences;
      return next;
    });
  };

  const handleAction = async (shouldSubmit) => {
    const strict = shouldSubmit || (isEdit && !isDraftEdit);
    const errors = validateForm(form, strict);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setFormError('Please fix the highlighted fields.');
      return;
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim() || null,
      targetAudience: form.targetAudience.trim() || null,
      targetLocation: form.targetLocation.trim() || null,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      duration: form.duration || null,
      budgetMinValue: form.budgetMinValue === '' ? null : Number(form.budgetMinValue),
      budgetMinUnit: form.budgetMinValue === '' ? null : form.budgetMinUnit,
      budgetMaxValue: form.budgetMaxValue === '' ? null : Number(form.budgetMaxValue),
      budgetMaxUnit: form.budgetMaxValue === '' ? null : form.budgetMaxUnit,
      flexibleBudget: Boolean(form.flexibleBudget),
      quotationsRequired: form.quotationsRequired || null,
      agencyPreferences: form.agencyPreferences,
      submit: shouldSubmit,
      ...(isEdit ? { version: initialBrief.version } : {}),
    };

    setSaving(true);
    setFormError('');
    setFieldErrors({});
    try {
      await onSubmit(payload);
    } catch (err) {
      const status = err?.response?.status;
      const serverErrors = err?.response?.data?.fieldErrors;
      if (serverErrors && typeof serverErrors === 'object') {
        const normalized = {};
        Object.entries(serverErrors).forEach(([k, v]) => {
          normalized[k.startsWith('agencyPreferences') ? 'agencyPreferences' : k] = v;
        });
        setFieldErrors(normalized);
      }
      setFormError(apiErrorMessage(err));
      if (status === 409 && onConflict) {
        onConflict(err);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: 16,
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="campaign-form-title"
        className="section-card"
        style={{
          width: '100%',
          maxWidth: 680,
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: 24,
          background: 'var(--surface, #fff)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 16,
          }}
        >
          <h3 id="campaign-form-title" style={{ margin: 0 }}>
            {isEdit ? 'Edit Campaign Brief' : 'New Campaign Brief'}
          </h3>
          <button
            type="button"
            className="btn-ghost"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
          >
            ×
          </button>
        </div>

        {isScheduledEdit && (
          <div
            role="status"
            style={{
              padding: '10px 12px',
              marginBottom: 14,
              borderRadius: 8,
              background: '#fef3c7',
              color: '#92400e',
              fontSize: 13,
            }}
          >
            Editing a scheduled brief will send it back to <strong>Pending Review</strong>.
          </div>
        )}

        {formError && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              marginBottom: 14,
              borderRadius: 8,
              background: '#fee2e2',
              color: '#991b1b',
              fontSize: 13,
            }}
          >
            {formError}
          </div>
        )}

        <div style={{ display: 'grid', gap: 14 }}>
          <div>
            <label htmlFor="cb-title">Project Title *</label>
            <input
              ref={titleInputRef}
              id="cb-title"
              type="text"
              value={form.title}
              onChange={(e) => setField('title', e.target.value)}
              maxLength={200}
              aria-invalid={Boolean(fieldErrors.title)}
              style={{ width: '100%' }}
            />
            {fieldErrors.title && (
              <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.title}</div>
            )}
          </div>

          <div>
            <label htmlFor="cb-description">Description</label>
            <textarea
              id="cb-description"
              rows={3}
              value={form.description}
              onChange={(e) => setField('description', e.target.value)}
              maxLength={2000}
              aria-invalid={Boolean(fieldErrors.description)}
              style={{ width: '100%' }}
            />
            {fieldErrors.description && (
              <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.description}</div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor="cb-audience">Target Audience</label>
              <input
                id="cb-audience"
                type="text"
                value={form.targetAudience}
                onChange={(e) => setField('targetAudience', e.target.value)}
                maxLength={500}
                aria-invalid={Boolean(fieldErrors.targetAudience)}
                style={{ width: '100%' }}
              />
              {fieldErrors.targetAudience && (
                <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.targetAudience}</div>
              )}
            </div>
            <div>
              <label htmlFor="cb-location">Target Location</label>
              <input
                id="cb-location"
                type="text"
                value={form.targetLocation}
                onChange={(e) => setField('targetLocation', e.target.value)}
                maxLength={300}
                aria-invalid={Boolean(fieldErrors.targetLocation)}
                style={{ width: '100%' }}
              />
              {fieldErrors.targetLocation && (
                <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.targetLocation}</div>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            <div>
              <label htmlFor="cb-start">Start Date</label>
              <input
                id="cb-start"
                type="date"
                value={form.startDate}
                onChange={(e) => setField('startDate', e.target.value)}
                aria-invalid={Boolean(fieldErrors.startDate)}
                style={{ width: '100%' }}
              />
              {fieldErrors.startDate && (
                <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.startDate}</div>
              )}
            </div>
            <div>
              <label htmlFor="cb-end">End Date</label>
              <input
                id="cb-end"
                type="date"
                value={form.endDate}
                onChange={(e) => setField('endDate', e.target.value)}
                aria-invalid={Boolean(fieldErrors.endDate)}
                style={{ width: '100%' }}
              />
              {fieldErrors.endDate && (
                <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.endDate}</div>
              )}
            </div>
            <div>
              <label htmlFor="cb-duration">Duration</label>
              <select
                id="cb-duration"
                value={form.duration}
                onChange={(e) => setField('duration', e.target.value)}
                aria-invalid={Boolean(fieldErrors.duration)}
                style={{ width: '100%' }}
              >
                {DURATIONS.map((d) => {
                  const val = typeof d === 'string' ? d : d.value;
                  const label = typeof d === 'string' ? d : d.label;
                  return (
                    <option key={val || 'empty'} value={val}>
                      {label}
                    </option>
                  );
                })}
              </select>
              {fieldErrors.duration && (
                <div style={{ color: '#b91c1c', fontSize: 12 }}>{fieldErrors.duration}</div>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 120px 1fr 120px', gap: 10 }}>
            <div>
              <label htmlFor="cb-min-budget">Min Budget</label>
              <input
                id="cb-min-budget"
                type="number"
                min="0"
                step="0.01"
                value={form.budgetMinValue}
                onChange={(e) => setField('budgetMinValue', e.target.value)}
                aria-invalid={Boolean(fieldErrors.budgetMinValue)}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="cb-min-unit">Unit</label>
              <select
                id="cb-min-unit"
                value={form.budgetMinUnit}
                onChange={(e) => setField('budgetMinUnit', e.target.value)}
                style={{ width: '100%' }}
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cb-max-budget">Max Budget</label>
              <input
                id="cb-max-budget"
                type="number"
                min="0"
                step="0.01"
                value={form.budgetMaxValue}
                onChange={(e) => setField('budgetMaxValue', e.target.value)}
                aria-invalid={Boolean(fieldErrors.budgetMaxValue)}
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label htmlFor="cb-max-unit">Unit</label>
              <select
                id="cb-max-unit"
                value={form.budgetMaxUnit}
                onChange={(e) => setField('budgetMaxUnit', e.target.value)}
                style={{ width: '100%' }}
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {(fieldErrors.budgetMinValue || fieldErrors.budgetMaxValue) && (
            <div style={{ color: '#b91c1c', fontSize: 12 }}>
              {fieldErrors.budgetMinValue || fieldErrors.budgetMaxValue}
            </div>
          )}

          <div style={{ display: 'flex', gap: 20, alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="checkbox"
                checked={form.flexibleBudget}
                onChange={(e) => setField('flexibleBudget', e.target.checked)}
              />
              Flexible budget
            </label>
            <div style={{ minWidth: 180 }}>
              <label htmlFor="cb-quotes" style={{ marginRight: 8 }}>
                Quotations Required
              </label>
              <select
                id="cb-quotes"
                value={form.quotationsRequired}
                onChange={(e) => setField('quotationsRequired', e.target.value)}
                aria-invalid={Boolean(fieldErrors.quotationsRequired)}
              >
                <option value="">Select count</option>
                {QUOTE_CARDS.map((q) => (
                  <option key={q.value} value={q.value}>
                    {q.label}
                  </option>
                ))}
              </select>
              {fieldErrors.quotationsRequired && (
                <div style={{ color: '#b91c1c', fontSize: 12 }}>
                  {fieldErrors.quotationsRequired}
                </div>
              )}
            </div>
          </div>

          <fieldset style={{ border: 'none', padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 500, marginBottom: 6 }}>Agency Preferences</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {AGENCY_PREFS.map((p) => {
                const checked = form.agencyPreferences.includes(p.value);
                return (
                  <label
                    key={p.value}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 10px',
                      borderRadius: 6,
                      border: '1px solid var(--border, #d1d5db)',
                      cursor: 'pointer',
                      fontSize: 13,
                    }}
                  >
                    <input type="checkbox" checked={checked} onChange={() => togglePref(p.value)} />
                    {p.label}
                  </label>
                );
              })}
            </div>
            {fieldErrors.agencyPreferences && (
              <div style={{ color: '#b91c1c', fontSize: 12, marginTop: 4 }}>
                {fieldErrors.agencyPreferences}
              </div>
            )}
          </fieldset>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
          <button type="button" className="btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          {showSaveDraft && (
            <button
              type="button"
              className="btn-secondary"
              disabled={saving}
              onClick={() => handleAction(false)}
            >
              {saving ? 'Saving…' : 'Save as Draft'}
            </button>
          )}
          <button
            type="button"
            className="btn-primary"
            disabled={saving}
            onClick={() => handleAction(true)}
          >
            {saving ? 'Submitting…' : isEdit && !isDraftEdit ? 'Save Changes' : 'Submit Brief'}
          </button>
        </div>
      </div>
    </div>
  );
}
