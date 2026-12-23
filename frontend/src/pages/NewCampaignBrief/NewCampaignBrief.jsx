import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import {
  CAMPAIGN_STATUS_META,
  isCampaignDraft,
  isCampaignEditable,
} from '@/features/advertiser/advertiserConstants';
import {
  createEmptyCampaignForm,
  extractServerFieldErrors,
  getCampaignFieldErrors,
  mapCampaignToFormData,
  mapFormDataToCampaignPayload,
  serializeCampaignFormState,
  validateCampaignStep,
} from '@/features/advertiser/campaignMappers';
import { apiErrorMessage } from '@/lib/apiClient';
import { RegisterProvider, RegisterShell, SuccessScreen, useRegister } from '@/features/register';
import { CampaignStep1, CampaignStep2 } from './steps';
import './NewCampaignBrief.css';

const STEPS = [
  { title: 'Project Details', desc: 'Overview, audience, timeline' },
  { title: 'Budget & Quotations', desc: 'Range, quotes, preferences' },
];

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

const tIcon = (paths) => (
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
    {paths}
  </svg>
);

const DRAFT_TIMELINE = [
  {
    title: 'Draft saved',
    text: 'Your campaign brief is saved privately in My Campaigns.',
    icon: tIcon(
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </>,
    ),
  },
  {
    title: 'Submit when ready',
    text: 'Complete the remaining fields and submit whenever you are ready for agency quotes.',
    icon: tIcon(<polyline points="20 6 9 17 4 12" />),
  },
];

const SUBMIT_TIMELINE = [
  {
    title: 'Brief submitted',
    text: 'Your campaign brief has been recorded with your budget and timeline.',
    icon: tIcon(
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </>,
    ),
  },
  {
    title: 'Admin review in progress',
    text: 'Our team reviews campaign briefs before matching them with verified agencies.',
    icon: tIcon(
      <>
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </>,
    ),
  },
  {
    title: 'Receive quotations',
    text: 'Matched agencies will send proposals directly to your Advertiser Dashboard.',
    icon: tIcon(<polyline points="20 6 9 17 4 12" />),
  },
];

function CampaignWizardBody({
  isEdit,
  campaignId,
  initialStatus,
  initialVersion,
  onDirtyChange,
  onSubmitted,
}) {
  const {
    currentStep,
    data,
    selections,
    submitted,
    submitting,
    submit,
    showToast,
    goToStep,
    replaceData,
    replaceSelections,
  } = useRegister();

  const [status, setStatus] = useState(initialStatus || 'DRAFT');
  const [version, setVersion] = useState(initialVersion ?? null);
  const [resultStatus, setResultStatus] = useState(null);
  const [serverErrors, setServerErrors] = useState({});
  const [conflictState, setConflictState] = useState(null);
  const [reloading, setReloading] = useState(false);
  const [postUploads, setPostUploads] = useState([]);
  const [savedCampaignId, setSavedCampaignId] = useState(campaignId ?? null);

  const updatePostUpload = useCallback((uploadId, patch) => {
    setPostUploads((prev) =>
      prev.map((item) => (item.uploadId === uploadId ? { ...item, ...patch } : item)),
    );
  }, []);

  const [baseline, setBaseline] = useState(() => serializeCampaignFormState(data, selections));
  const baselineRef = useRef(baseline);
  const submitModeRef = useRef(false);

  const isDraft = !isEdit || isCampaignDraft(status);
  const isScheduledEdit = isEdit && status === 'SCHEDULED';

  const currentSnapshot = useMemo(
    () => serializeCampaignFormState(data, selections),
    [data, selections],
  );
  const isDirty = !submitted && currentSnapshot !== baseline;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (submitted) onSubmitted?.();
  }, [submitted, onSubmitted]);

  const clearError = useCallback((fieldKey) => {
    setServerErrors((prev) => {
      if (!(fieldKey in prev)) return prev;
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
  }, []);

  const handleSaveDraft = useCallback(() => {
    submitModeRef.current = false;
    setConflictState(null);
    setServerErrors({});
    submit({ asDraft: true });
  }, [submit]);

  const handleSubmitPrimary = useCallback(() => {
    submitModeRef.current = true;
    setConflictState(null);
    setServerErrors({});
    submit({ asDraft: false });
  }, [submit]);

  // Wrap server save through a ref-driven callback so RegisterProvider's onSubmit
  // stays cleanly decoupled from modal/drawer state.
  useEffect(() => {
    CampaignWizardBody._active = {
      isEdit,
      campaignId,
      version,
      isDraft,
      baselineRef,
      setBaseline,
      setStatus,
      setVersion,
      setResultStatus,
      setServerErrors,
      setConflictState,
      setPostUploads,
      setSavedCampaignId,
      updatePostUpload,
      goToStep,
      showToast,
    };
    return () => {
      CampaignWizardBody._active = null;
    };
  }, [isEdit, campaignId, version, isDraft, updatePostUpload, goToStep, showToast]);

  const handleReloadLatest = async () => {
    if (!campaignId) return;
    const confirmed = window.confirm(
      'Reloading the latest version will replace your current unsaved changes with the saved version from the server. Continue?',
    );
    if (!confirmed) return;

    setReloading(true);
    try {
      const fresh = await advertiserApi.getCampaign(campaignId);
      const mapped = mapCampaignToFormData(fresh);
      replaceData(mapped.initialData);
      replaceSelections(mapped.initialSelections);
      const nextBaseline = serializeCampaignFormState(mapped.initialData, mapped.initialSelections);
      baselineRef.current = nextBaseline;
      setBaseline(nextBaseline);
      setStatus(fresh.status);
      setVersion(fresh.version);
      if (CampaignWizardBody._active) {
        CampaignWizardBody._active.version = fresh.version;
      }
      setServerErrors({});
      setConflictState(null);

      if (!isCampaignEditable(fresh.status)) {
        setConflictState({
          type: 'NOT_EDITABLE',
          message: `This campaign is now ${CAMPAIGN_STATUS_META[fresh.status]?.label || fresh.status} and can no longer be edited.`,
        });
      } else {
        showToast('Reloaded the latest saved campaign brief.', 'success');
      }
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not reload the latest campaign brief.'), 'error');
    } finally {
      setReloading(false);
    }
  };

  const retryPostUpload = async (item) => {
    if (!savedCampaignId) return;
    updatePostUpload(item.uploadId, { status: 'uploading', error: '' });
    try {
      await advertiserApi.uploadCampaignMedia(
        savedCampaignId,
        item.category,
        item.file,
        item.uploadId,
      );
      updatePostUpload(item.uploadId, { status: 'uploaded', error: '' });
    } catch (err) {
      updatePostUpload(item.uploadId, {
        status: 'failed',
        error: apiErrorMessage(err, 'Upload failed. Please retry.'),
      });
    }
  };

  if (submitted) {
    const savedDraft = resultStatus === 'DRAFT';
    const backToReview = isScheduledEdit && resultStatus === 'PENDING_REVIEW';
    return (
      <>
        <SuccessScreen
          accent="var(--indigo, #4f46e5)"
          title={savedDraft ? 'Draft' : isEdit ? 'Changes' : 'Campaign'}
          titleEm={savedDraft ? 'Saved' : isEdit ? 'Saved' : 'Submitted'}
          desc={
            savedDraft
              ? 'Your campaign brief draft has been saved. You can complete and submit it anytime from My Campaigns.'
              : backToReview
                ? 'Your updates have been saved. Because this campaign was scheduled, it has been moved back to Pending Review for verification.'
                : 'Your campaign brief has been submitted for review. Matched agencies will respond with quotations once approved.'
          }
          timeline={savedDraft ? DRAFT_TIMELINE : SUBMIT_TIMELINE}
          dashboardTo={ROUTES.advertiserCampaignsTab}
          dashboardLabel="Back to My Campaigns"
        />
        {postUploads.length > 0 && (
          <div
            style={{
              maxWidth: 460,
              margin: '0 auto 20px',
              padding: 16,
              border: '1px solid var(--border, #e5e7eb)',
              borderRadius: 12,
              textAlign: 'left',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600 }}>Campaign Attachments</div>
            {postUploads.map((item) => (
              <div
                key={item.uploadId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: 12.5,
                }}
              >
                <div>
                  <div>{item.title}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>{item.file.name}</div>
                  {item.error && (
                    <div style={{ fontSize: 11.5, color: '#b91c1c' }}>{item.error}</div>
                  )}
                </div>
                {item.status === 'uploading' && <span>Uploading…</span>}
                {item.status === 'uploaded' && (
                  <span style={{ color: 'var(--green)', fontWeight: 600 }}>Uploaded</span>
                )}
                {item.status === 'failed' && (
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ fontSize: 12, padding: '4px 10px' }}
                    onClick={() => retryPostUpload(item)}
                  >
                    Retry
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </>
    );
  }

  const statusNotice = isScheduledEdit ? (
    <>
      <strong>Heads up:</strong> Saving changes to a scheduled campaign will send it back to{' '}
      <strong>Pending Review</strong> for verification before it goes live.
    </>
  ) : null;

  const primaryLabel = isEdit && !isDraft ? 'Save Changes' : 'Submit Campaign';

  return (
    <>
      {conflictState && (
        <div className="campaign-conflict-banner" role="alert">
          <span>{conflictState.message}</span>
          {conflictState.type === 'VERSION_CONFLICT' ? (
            <button
              type="button"
              className="btn-secondary"
              disabled={reloading}
              onClick={handleReloadLatest}
            >
              {reloading ? 'Reloading…' : 'Reload Latest'}
            </button>
          ) : (
            <Link to={ROUTES.advertiserCampaignsTab} className="btn-secondary">
              Back to My Campaigns
            </Link>
          )}
        </div>
      )}

      {currentStep === 1 ? (
        <CampaignStep1
          serverErrors={serverErrors}
          onClearError={clearError}
          onSaveDraft={handleSaveDraft}
          showDraftAction={isDraft}
          submitting={submitting}
          statusNotice={statusNotice}
        />
      ) : (
        <CampaignStep2
          campaignId={campaignId}
          serverErrors={serverErrors}
          onClearError={clearError}
          onSaveDraft={handleSaveDraft}
          onSubmitPrimary={handleSubmitPrimary}
          showDraftAction={isDraft}
          primaryLabel={primaryLabel}
          submitting={submitting}
          statusNotice={statusNotice}
        />
      )}
    </>
  );
}

export function NewCampaignBrief() {
  const { id } = useParams();
  const isEdit = Boolean(id);

  const [initialForm, setInitialForm] = useState(() =>
    isEdit ? null : { ...createEmptyCampaignForm(), status: 'DRAFT', version: null },
  );
  const [loading, setLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const dirtyRef = useRef(false);
  const submittedRef = useRef(false);

  const handleDirtyChange = useCallback((dirty) => {
    dirtyRef.current = dirty;
  }, []);

  const handleSubmitted = useCallback(() => {
    submittedRef.current = true;
    dirtyRef.current = false;
  }, []);

  useEffect(() => {
    const onBeforeUnload = (e) => {
      if (dirtyRef.current && !submittedRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  useEffect(() => {
    if (!isEdit) return undefined;
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        const brief = await advertiserApi.getCampaign(id, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const mapped = mapCampaignToFormData(brief);
        setInitialForm({
          ...mapped,
          status: brief.status,
          version: brief.version,
        });
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setLoadError(apiErrorMessage(err, 'Could not load campaign brief.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    load();
    return () => controller.abort();
  }, [id, isEdit, reloadTick]);

  const handleCancel = useCallback((e) => {
    if (dirtyRef.current && !submittedRef.current) {
      const ok = window.confirm('You have unsaved changes. Leave this page and discard them?');
      if (!ok) {
        e?.preventDefault?.();
      }
    }
  }, []);

  const validate = useCallback(
    (step, ctx) => {
      const isDraft = !isEdit || isCampaignDraft(initialForm?.status);
      // Allow moving from Step 1 -> Step 2 with draft-level checks when still in draft,
      // so users can save a draft from either step without hitting premature blockers.
      return validateCampaignStep(step, ctx, { strict: !isDraft });
    },
    [isEdit, initialForm?.status],
  );

  const validateSubmit = useCallback(({ data, selections, showToast, options }) => {
    const strict = !options?.asDraft;
    const errors = getCampaignFieldErrors(data, selections, { strict });
    const entries = Object.entries(errors);
    if (entries.length > 0) {
      const active = CampaignWizardBody._active;
      active?.setServerErrors(errors);
      const firstMsg = entries[0][1];
      showToast?.(firstMsg, 'error');
      const firstStep =
        entries[0][0] === 'f_budgetMinValue' ||
        entries[0][0] === 'f_budgetMaxValue' ||
        entries[0][0] === 'f_quoteCount' ||
        entries[0][0] === 'agencyPref'
          ? 2
          : 1;
      active?.goToStep?.(firstStep);
      return false;
    }
    return true;
  }, []);

  const onSubmit = useCallback(async ({ data, selections, options }) => {
    const active = CampaignWizardBody._active;
    const submitFlag = !options?.asDraft;
    const payload = mapFormDataToCampaignPayload(data, selections, {
      submit: submitFlag,
      version: active?.isEdit ? active.version : undefined,
    });

    try {
      const saved = active?.isEdit
        ? await advertiserApi.updateCampaign(active.campaignId, payload)
        : await advertiserApi.createCampaign(payload);

      if (active) {
        const nextBaseline = serializeCampaignFormState(data, selections);
        active.baselineRef.current = nextBaseline;
        active.setBaseline(nextBaseline);
        active.setStatus(saved.status);
        active.setVersion(saved.version);
        active.setResultStatus(saved.status);
        active.setSavedCampaignId(saved.id);
        active.setServerErrors({});
        active.setConflictState(null);

        const queue = Array.isArray(data.f_campaignMediaQueue) ? data.f_campaignMediaQueue : [];
        if (!active.isEdit && saved?.id && queue.length > 0) {
          const initialUploads = queue.map((item) => ({
            ...item,
            status: 'uploading',
            error: '',
          }));
          active.setPostUploads(initialUploads);
          initialUploads.forEach((item) => {
            advertiserApi
              .uploadCampaignMedia(saved.id, item.category, item.file, item.uploadId)
              .then(() => {
                active.updatePostUpload(item.uploadId, { status: 'uploaded', error: '' });
              })
              .catch((uploadErr) => {
                active.updatePostUpload(item.uploadId, {
                  status: 'failed',
                  error: apiErrorMessage(uploadErr, 'Upload failed. Please retry.'),
                });
              });
          });
        }
      }
      return true;
    } catch (err) {
      const status = err?.response?.status;
      const errorCode = err?.response?.data?.errorCode;

      if (status === 409) {
        if (errorCode === 'CAMPAIGN_VERSION_CONFLICT') {
          active?.setConflictState({
            type: 'VERSION_CONFLICT',
            message:
              'This campaign was updated in another session. Reload the latest version before saving again.',
          });
          active?.showToast?.(
            'Version conflict detected. Reload latest to avoid overwriting changes.',
            'error',
          );
        } else {
          active?.setConflictState({
            type: 'NOT_EDITABLE',
            message: apiErrorMessage(
              err,
              'This campaign can no longer be edited in its current status.',
            ),
          });
          active?.showToast?.(
            apiErrorMessage(err, 'This campaign can no longer be edited.'),
            'error',
          );
        }
        return false;
      }

      if (status === 400) {
        const parsed = extractServerFieldErrors(err);
        active?.setServerErrors(parsed.fieldErrors);
        if (parsed.firstStep) {
          active?.goToStep?.(parsed.firstStep);
        }
        active?.showToast?.(parsed.message, 'error');
        return false;
      }

      throw new Error(apiErrorMessage(err, 'Could not save campaign brief. Please try again.'), {
        cause: err,
      });
    }
  }, []);

  if (loading) {
    return (
      <div className="new-campaign-brief-page" data-testid="campaign-loading">
        <div className="campaign-guard-card" role="status">
          <p>Loading campaign brief…</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="new-campaign-brief-page">
        <div className="campaign-guard-card" role="alert">
          <h2>Could not load campaign</h2>
          <p>{loadError}</p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setReloadTick((t) => t + 1)}
            >
              Retry
            </button>
            <Link to={ROUTES.advertiserCampaignsTab} className="btn-primary">
              Back to My Campaigns
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (isEdit && initialForm && !isCampaignEditable(initialForm.status)) {
    const label = CAMPAIGN_STATUS_META[initialForm.status]?.label || initialForm.status;
    return (
      <div className="new-campaign-brief-page">
        <div className="campaign-guard-card" role="alert">
          <h2>Campaign cannot be edited</h2>
          <p>
            Campaign briefs with status <strong>{label}</strong> are read-only and cannot be
            modified.
          </p>
          <Link to={ROUTES.advertiserCampaignsTab} className="btn-primary">
            Back to My Campaigns
          </Link>
        </div>
      </div>
    );
  }

  if (!initialForm) return null;

  return (
    <div className="advertiser-register-page new-campaign-brief-page">
      <RegisterProvider
        key={id ?? 'new'}
        totalSteps={2}
        validate={validate}
        validateSubmit={validateSubmit}
        initialData={initialForm.initialData}
        initialSelections={initialForm.initialSelections}
        onSubmit={onSubmit}
      >
        <RegisterShell
          tagline={isEdit ? 'Edit Campaign Brief' : 'Create New Campaign'}
          steps={STEPS}
          cancelTo={ROUTES.advertiserCampaignsTab}
          onCancel={handleCancel}
        >
          <CampaignWizardBody
            isEdit={isEdit}
            campaignId={id}
            initialStatus={initialForm.status}
            initialVersion={initialForm.version}
            onDirtyChange={handleDirtyChange}
            onSubmitted={handleSubmitted}
          />
        </RegisterShell>
      </RegisterProvider>
    </div>
  );
}

export default NewCampaignBrief;
