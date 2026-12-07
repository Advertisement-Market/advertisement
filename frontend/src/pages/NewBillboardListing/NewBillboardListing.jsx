import { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import { ROUTES } from '@/lib/routes';
import { RegisterProvider, RegisterShell, useRegister, SuccessScreen } from '@/features/register';
import { ListingStep1, ListingStep2, ListingStep3 } from './steps';
import {
  mapBillboardListing,
  mapListingToFormData,
  mapFormDataToPatchPayload,
} from '@/features/auth/registrationMappers';
import { availabilityApi } from '@/features/availability/availabilityApi';
import {
  blocksToDayStatusMap,
  dayStatusMapToRanges,
} from '@/features/availability/availabilityUtils';
import { ownerListingApi } from '@/features/owner/ownerListingApi';
import { planMediaSyncBatches, executeMediaSyncBatches } from '@/features/owner/mediaSyncBatcher';
import { normalizeUploadItem } from '../OwnerRegister/widgets';
import { LISTINGS } from '@/pages/OwnerDashboard/data';
import { apiErrorMessage } from '@/lib/apiClient';
import {
  isOther,
  isBlank,
  FieldFormatError,
  decimalRange,
  isValidPincode,
  isValidCityOrState,
  integer,
  maxDecimals,
} from '@/lib/validators';
import {
  maxDurationForUnit,
  validatePricingPackages,
} from '@/features/auth/pricingPackageDefaults';
import './NewBillboardListing.css';

const STEPS = [
  { title: 'Billboard Details', desc: 'Location, type, size, audience' },
  { title: 'Pricing & Availability', desc: 'Rates, packages, calendar' },
  { title: 'Media Uploads', desc: 'Photos with geotag, video' },
];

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

const SUCCESS_TIMELINE = [
  {
    title: 'Listing submitted',
    text: 'Your billboard specifications and media uploads have been recorded.',
    icon: tIcon(
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
      </>,
    ),
  },
  {
    title: 'Admin verification in progress',
    text: 'Our team verifies listing parameters within 24–48 hours.',
    icon: tIcon(
      <>
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </>,
    ),
  },
  {
    title: 'Live on marketplace',
    text: 'Once approved, advertisers can discover and send quote requests.',
    icon: tIcon(<polyline points="20 6 9 17 4 12" />),
  },
];

const EDIT_SUCCESS_TIMELINE = [
  {
    title: 'Changes saved',
    text: 'Your updated inventory specifications and rate card have been saved.',
    icon: tIcon(<polyline points="20 6 9 17 4 12" />),
  },
  {
    title: 'Marketplace updated',
    text: 'Your listing updates are now active and visible to advertisers.',
    icon: tIcon(
      <>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </>,
    ),
  },
];

const DRAFT_SUCCESS_TIMELINE = [
  {
    title: 'Draft saved',
    text: 'Your billboard details and pricing have been saved as a draft.',
    icon: tIcon(<polyline points="20 6 9 17 4 12" />),
  },
  {
    title: 'Upload photos to publish',
    text: 'Add at least 2 daylight photos from My Listings to submit for verification.',
    icon: tIcon(
      <>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </>,
    ),
  },
];

// eslint-disable-next-line react-refresh/only-export-components
export function validate(step, { data, showToast }) {
  const d = (k) => String(data[k] ?? '').trim();
  const fail = (msg) => {
    showToast(msg, 'error');
    return false;
  };
  if (step === 1) {
    if (!d('f_bbName')) return fail('Please enter a billboard name.');
    if (d('f_bbName').length > 150) return fail('Billboard name must be at most 150 characters.');
    if (!d('f_bbAddr')) return fail('Please enter the billboard address.');
    if (d('f_bbAddr').length > 300)
      return fail('Billboard address must be at most 300 characters.');
    if (d('f_bbLandmark').length > 200)
      return fail('Nearby landmark must be at most 200 characters.');
    if (!d('f_bbCity')) return fail('Please enter the billboard city.');
    if (!isValidCityOrState(d('f_bbCity')))
      return fail('Please enter a valid billboard city name (letters and spaces only).');
    if (!d('f_bbState')) return fail('Please enter the billboard state.');
    if (!isValidCityOrState(d('f_bbState')))
      return fail('Please enter a valid billboard state name (letters and spaces only).');
    if (!d('f_bbPin')) return fail('Please enter the billboard pincode.');
    if (!isValidPincode(d('f_bbPin')))
      return fail('Please enter a valid 6-digit billboard pincode (cannot start with 0).');
    if (!d('f_bbType')) return fail('Please select a billboard type.');
    if (isOther(d('f_bbType'))) {
      if (isBlank(d('f_bbTypeOther'))) return fail('Please describe the billboard type.');
      if (d('f_bbTypeOther').length > 120)
        return fail('Billboard type must be at most 120 characters.');
      if (!/^[a-zA-Z\s]+$/.test(d('f_bbTypeOther')))
        return fail('Billboard type must contain letters only.');
    }
    if (!d('f_bbWidth') || !d('f_bbHeight')) return fail('Please enter the billboard dimensions.');
    if (integer()(d('f_bbWidth'))) return fail('Width must be a whole number.');
    if (Number(d('f_bbWidth')) < 1) return fail('Width must be at least 1 ft.');
    if (Number(d('f_bbWidth')) > 200) return fail('Width cannot exceed 200 ft.');
    if (integer()(d('f_bbHeight'))) return fail('Height must be a whole number.');
    if (Number(d('f_bbHeight')) < 1) return fail('Height must be at least 1 ft.');
    if (Number(d('f_bbHeight')) > 100) return fail('Height cannot exceed 100 ft.');
    if (d('f_bbGroundHeight')) {
      if (integer()(d('f_bbGroundHeight'))) return fail('Ground height must be a whole number.');
      if (Number(d('f_bbGroundHeight')) < 0) return fail('Ground height cannot be negative.');
      if (Number(d('f_bbGroundHeight')) > 300) return fail('Ground height cannot exceed 300 ft.');
    }
    if (!d('f_facing')) return fail('Please select a facing direction.');
    if (!d('f_trafficType')) return fail('Please select a traffic type.');
    if (isOther(d('f_trafficType'))) {
      if (isBlank(d('f_trafficOther'))) return fail('Please describe the traffic type.');
      if (d('f_trafficOther').length > 120)
        return fail('Traffic type description must be at most 120 characters.');
    }
    if (!d('f_audience')) return fail('Please select an audience type.');
    if (isOther(d('f_audience'))) {
      if (isBlank(d('f_audienceOther'))) return fail('Please describe the audience type.');
      if (d('f_audienceOther').length > 120)
        return fail('Audience type description must be at most 120 characters.');
    }
    if (d('f_footfall').length > 60) return fail('Daily footfall must be at most 60 characters.');
  }
  if (step === 2) {
    if (!d('f_startPrice')) return fail('Please enter a starting price.');
    const spErr = decimalRange(100, 10000000)(d('f_startPrice'));
    if (spErr) {
      const spNum = Number(d('f_startPrice'));
      if (Number.isNaN(spNum))
        return fail('Enter a valid starting price (digits only, e.g. 9500).');
      if (spNum < 100) return fail('Starting price must be at least ₹100/day.');
      if (spNum > 10000000) return fail('Starting price cannot exceed ₹1,00,00,000/day.');
      return fail('Enter a valid starting price (digits only, e.g. 9500).');
    }
    if (maxDecimals(2)(d('f_startPrice')))
      return fail('Starting price can have at most 2 decimal places.');
    const minVal = d('f_minBookingValue') ?? (d('f_minBooking') ? 1 : null);
    const numMin = Number(minVal);
    if (!minVal || Number.isNaN(numMin) || numMin <= 0)
      return fail('Please enter a valid minimum booking duration.');
    if (!Number.isInteger(numMin) || String(minVal).includes('.'))
      return fail('Minimum booking duration must be a whole number.');
    const minUnit = d('f_minBookingUnit') || 'MONTHS';
    if (!['DAYS', 'WEEKS', 'MONTHS', 'YEARS'].includes(minUnit))
      return fail('Please select a valid booking duration unit.');
    const maxMinVal = maxDurationForUnit(minUnit);
    if (numMin > maxMinVal)
      return fail(
        minUnit === 'YEARS'
          ? 'Minimum booking duration cannot exceed 100 years.'
          : 'Minimum booking duration cannot exceed 1000.',
      );
    if (Array.isArray(data.f_pricingPackages) && data.f_pricingPackages.length > 0) {
      const { firstError } = validatePricingPackages(data.f_pricingPackages);
      if (firstError) return fail(firstError);
    }
    if (d('f_discountNote').length > 500)
      return fail('Discount note must be at most 500 characters.');
  }
  if (step === 3) {
    const isDraft = data.status === 'DRAFT';
    const isSavingDraftOnly = isDraft && !data.f_submitForReview;
    if (!isSavingDraftOnly) {
      const stagedDeletes = Array.isArray(data.f_stagedDeleteIds) ? data.f_stagedDeleteIds : [];
      const existingDay = Array.isArray(data.f_existingDayPhotos)
        ? data.f_existingDayPhotos.filter(
            (m) => !stagedDeletes.some((sid) => String(sid) === String(m?.id)),
          ).length
        : 0;
      const newDay = Array.isArray(data.f_dayPhotos) ? data.f_dayPhotos.length : 0;
      if (existingDay + newDay < 2) {
        return fail('At least 2 daylight photos are required to submit a billboard listing.');
      }
    }
  }
  return true;
}

const STEP_COMPONENTS = [ListingStep1, ListingStep2, ListingStep3];

function EditAvailabilityHydrator({ isEdit, listingId }) {
  const { field, setField } = useRegister();
  const dirtyRef = useRef(false);
  const isDirty = Boolean(field('f_availabilityDirty'));

  useEffect(() => {
    dirtyRef.current = isDirty;
  }, [isDirty]);

  useEffect(() => {
    if (!isEdit || !listingId || !/^\d+$/.test(String(listingId))) return;
    let ignore = false;
    Promise.resolve(availabilityApi.getListingAvailability(listingId))
      .then((res) => {
        if (ignore || !res) return;
        const { statusMap, confirmedDates, holdDates } = blocksToDayStatusMap(res.blocks || []);
        if (!dirtyRef.current) {
          const ownerBlocked = {};
          for (const [k, v] of Object.entries(statusMap)) {
            if (v === 'blocked' && !confirmedDates.has(k) && !holdDates.has(k)) {
              ownerBlocked[k] = 'blocked';
            }
          }
          setField('f_blockedDates', ownerBlocked);
        }
        setField('f_lockedBookedDates', Array.from(confirmedDates));
        setField('f_lockedHoldDates', Array.from(holdDates));
        setField('f_availabilityEtag', res.etag ?? null);
        setField('f_availabilityServerToday', res.today ?? null);
        setField('f_availabilityLoaded', true);
      })
      .catch(() => {
        // Edit metadata/media flow still works even if availability preload is unavailable.
      });
    return () => {
      ignore = true;
    };
  }, [isEdit, listingId, setField]);

  return null;
}

function WizardBody({ isEdit, listingId, initialStatus, savedAsDraft }) {
  const { currentStep, submitted, field } = useRegister();
  if (submitted) {
    if (!isEdit && savedAsDraft) {
      return (
        <SuccessScreen
          accent="var(--teal)"
          title="Draft Saved!"
          desc="Your billboard listing has been saved as a draft. Add at least 2 daylight photos from My Listings when you are ready to submit for verification."
          timeline={DRAFT_SUCCESS_TIMELINE}
          dashboardTo={ROUTES.ownerListingsTab}
          dashboardLabel="Back to Dashboard"
        />
      );
    }
    const isResubmitted =
      isEdit &&
      (initialStatus === 'REJECTED' ||
        (initialStatus === 'DRAFT' && Boolean(field('f_submitForReview'))));
    return (
      <SuccessScreen
        accent="var(--teal)"
        title={isEdit ? 'Billboard Updated!' : 'Billboard Listed!'}
        desc={
          isResubmitted
            ? 'Your billboard listing has been updated and submitted for verification. It will be live on the marketplace once verified.'
            : isEdit
              ? 'Your billboard listing has been successfully updated.'
              : 'Your billboard listing has been created and submitted for verification. It will be live on the marketplace once verified.'
        }
        timeline={
          isResubmitted ? SUCCESS_TIMELINE : isEdit ? EDIT_SUCCESS_TIMELINE : SUCCESS_TIMELINE
        }
        dashboardTo={ROUTES.ownerListingsTab}
        dashboardLabel="Back to Dashboard"
      />
    );
  }
  const Step = STEP_COMPONENTS[currentStep - 1];
  return (
    <>
      <EditAvailabilityHydrator isEdit={isEdit} listingId={listingId} />
      <Step />
    </>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function createSubmitHandler({ isEdit, id, apiClient = ownerListingApi, mapPayload } = {}) {
  return async ({ data }) => {
    let payload;
    try {
      payload = mapPayload
        ? mapPayload(data, isEdit)
        : isEdit
          ? mapFormDataToPatchPayload(data)
          : mapBillboardListing(data);
    } catch (err) {
      if (err instanceof FieldFormatError) {
        throw new Error(err.userMessage, { cause: err });
      }
      throw err;
    }

    try {
      if (isEdit) {
        await apiClient.updateListing(id, payload);
      } else {
        await apiClient.createListing(payload);
      }
    } catch (err) {
      const fallback = isEdit
        ? 'Failed to update billboard listing.'
        : 'Failed to create billboard listing.';
      throw new Error(apiErrorMessage(err, fallback), { cause: err });
    }
  };
}

export function NewBillboardListing() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const stateListing = location.state?.listing;
  const isEdit = Boolean(id);

  const [initialData, setInitialData] = useState(() => {
    if (!isEdit) return { f_minBookingValue: 1, f_minBookingUnit: 'MONTHS' };
    if (stateListing) return mapListingToFormData(stateListing);
    return null;
  });
  const [loading, setLoading] = useState(() => isEdit && !stateListing);
  const [savedAsDraft, setSavedAsDraft] = useState(false);
  const isSubmittingRef = useRef(false);
  const createdListingIdRef = useRef(null);
  const completedUploadIdsRef = useRef(new Set());
  const completedDeleteIdsRef = useRef(new Set());

  useEffect(() => {
    if (!isEdit) {
      return;
    }

    if (!/^\d+$/.test(id)) {
      navigate(ROUTES.ownerDashboard, { replace: true });
      return;
    }

    let ignore = false;
    const controller = new AbortController();

    async function fetchListing() {
      try {
        if (!stateListing) setLoading(true);
        const res = await ownerListingApi.getListing(id, { signal: controller.signal });
        if (ignore) return;
        const dto = res?.data ?? res;
        const mapped = mapListingToFormData(dto);
        setInitialData(mapped);
      } catch (err) {
        if (ignore || axios.isCancel?.(err) || err?.name === 'CanceledError') return;
        if (stateListing) {
          setInitialData(mapListingToFormData(stateListing));
          return;
        }
        if (import.meta.env.DEV) {
          const mock = LISTINGS.find((l) => String(l.id) === String(id));
          if (mock) {
            setInitialData(mapListingToFormData(mock));
            return;
          }
        }
        navigate(ROUTES.ownerDashboard, { replace: true });
      } finally {
        if (!ignore) setLoading(false);
      }
    }

    fetchListing();

    return () => {
      ignore = true;
      controller.abort();
    };
  }, [id, isEdit, navigate, stateListing]);

  const onSubmit = async ({ data, showToast, options }) => {
    if (isSubmittingRef.current) {
      return false;
    }
    const dayPhotos = data.f_dayPhotos || [];
    const existingDayCount = Array.isArray(data.f_existingDayPhotos)
      ? data.f_existingDayPhotos.length
      : 0;
    const totalDayPhotos = existingDayCount + dayPhotos.length;
    const autoSavedAsDraft = !isEdit && !options?.saveAsDraft && totalDayPhotos < 2;
    const saveAsDraft = !isEdit && (Boolean(options?.saveAsDraft) || totalDayPhotos < 2);
    isSubmittingRef.current = true;
    try {
      const stagedDeleteIds = data.f_stagedDeleteIds || [];
      const nightPhotos = data.f_nightPhotos || [];
      const surroundingPhotos = data.f_surroundingPhotos || [];
      const video = data.f_video || [];

      const allNewFiles = [
        ...dayPhotos
          .map(normalizeUploadItem)
          .filter(Boolean)
          .map((it) => ({ ...it, category: 'DAY_PHOTO' })),
        ...nightPhotos
          .map(normalizeUploadItem)
          .filter(Boolean)
          .map((it) => ({ ...it, category: 'NIGHT_PHOTO' })),
        ...surroundingPhotos
          .map(normalizeUploadItem)
          .filter(Boolean)
          .map((it) => ({ ...it, category: 'SURROUNDING_PHOTO' })),
        ...video
          .map(normalizeUploadItem)
          .filter(Boolean)
          .map((it) => ({ ...it, category: 'VIDEO' })),
      ];

      const selectedCover = data.f_selectedCover;

      if (isEdit) {
        const listingStatus =
          data?.status || initialData?.status || stateListing?.status || 'DRAFT';
        const existingMedia =
          data?.f_existingMedia || initialData?.f_existingMedia || initialData?.media || [];

        const payload = mapFormDataToPatchPayload(data);
        await ownerListingApi.updateListing(id, payload);

        // 1. Synchronize media first (settles additions & staged deletions in safe batches)
        const batches = planMediaSyncBatches({
          items: allNewFiles,
          stagedDeleteIds,
          existingMedia,
          listingStatus,
        });

        if (batches.length > 0) {
          let syncResult;
          try {
            syncResult = await executeMediaSyncBatches({
              listingId: id,
              batches,
              syncMediaFn: ownerListingApi.syncMedia,
              selectedCover,
              completedUploadIds: completedUploadIdsRef.current,
              completedDeleteIds: completedDeleteIdsRef.current,
            });
          } catch (mediaErr) {
            if (mediaErr?.partialUpload?.isPartialEdit) {
              const { uploadedFiles, totalFiles } = mediaErr.partialUpload;
              const partialErr = new Error(
                mediaErr.isNonRetryable
                  ? `Some changes were saved (${uploadedFiles} of ${totalFiles} files uploaded), but a file exceeded the size limit: ${mediaErr.message}`
                  : `Some changes were saved (${uploadedFiles} of ${totalFiles} files uploaded). Please retry to finish remaining uploads.`,
                { cause: mediaErr },
              );
              partialErr.isSubmissionFailure = true;
              throw partialErr;
            }
            throw mediaErr;
          }

          // Safe state hydration: clear staged files and deletes immediately so retries won't duplicate
          data.f_stagedDeleteIds = [];
          data.f_dayPhotos = [];
          data.f_nightPhotos = [];
          data.f_surroundingPhotos = [];
          data.f_video = [];

          if (selectedCover?.type === 'NEW' && Array.isArray(syncResult)) {
            const activeCover = syncResult.find((m) => m.isCover);
            data.f_selectedCover = activeCover ? { type: 'EXISTING', id: activeCover.id } : null;
          }
        }

        // 2. If an existing photo was designated as cover, invoke setCover AFTER syncMedia
        const serverInitialCoverId = initialData?.media?.find((m) => m.isCover)?.id || null;
        if (
          selectedCover?.type === 'EXISTING' &&
          (selectedCover.id !== serverInitialCoverId ||
            stagedDeleteIds.includes(serverInitialCoverId))
        ) {
          try {
            await ownerListingApi.setCover(id, selectedCover.id);
          } catch (coverErr) {
            const coverError = new Error(
              `Media updated, but setting cover photo failed: ${apiErrorMessage(coverErr)}. Please retry setting cover.`,
              { cause: coverErr },
            );
            coverError.isSubmissionFailure = true;
            throw coverError;
          }
        }

        // Sync availability calendar if user modified blocked dates after hydration
        if (data.f_availabilityLoaded && data.f_availabilityDirty) {
          const ranges = dayStatusMapToRanges(
            data.f_blockedDates || {},
            new Set(data.f_lockedBookedDates || []),
            new Set(data.f_lockedHoldDates || []),
          );
          await availabilityApi.syncListingAvailability(id, ranges, data.f_availabilityEtag);
        }

        // If the listing was previously REJECTED, or DRAFT with submit requested,
        // submit for moderation review to prevent leaving listings stranded in DRAFT status.
        const prevStatus = data?.status || initialData?.status || stateListing?.status;
        const shouldSubmitForReview =
          prevStatus === 'REJECTED' || (prevStatus === 'DRAFT' && Boolean(data?.f_submitForReview));

        if (shouldSubmitForReview) {
          try {
            await ownerListingApi.submitListing(id);
          } catch (submitErr) {
            const submitMsg = apiErrorMessage(
              submitErr,
              'Failed to submit listing for verification.',
            );
            const submissionError = new Error(
              `Changes saved, but submitting for review failed: ${submitMsg} Please retry.`,
              { cause: submitErr },
            );
            submissionError.isSubmissionFailure = true;
            throw submissionError;
          }
        }
      } else {
        let newListingId = createdListingIdRef.current;
        if (!newListingId) {
          const payload = mapBillboardListing(data);
          const res = await ownerListingApi.createListing(payload);
          newListingId = res?.id ?? res?.data?.id;
          createdListingIdRef.current = newListingId;
        }

        // Upload media files in safe batches if any
        const batches = planMediaSyncBatches({
          items: allNewFiles,
          stagedDeleteIds: [],
          listingStatus: 'DRAFT',
        });

        if (batches.length > 0) {
          await executeMediaSyncBatches({
            listingId: newListingId,
            batches,
            syncMediaFn: ownerListingApi.syncMedia,
            selectedCover,
            assignFirstDayCover: true,
            completedUploadIds: completedUploadIdsRef.current,
            completedDeleteIds: completedDeleteIdsRef.current,
          });
        }

        if (saveAsDraft) {
          setSavedAsDraft(true);
          if (autoSavedAsDraft && showToast) {
            showToast(
              'Saved as draft — at least 2 daylight photos are required for verification. Add photos later from My Listings to submit for review.',
              'warning',
            );
          }
        } else {
          setSavedAsDraft(false);
          // Submit listing for moderation approval
          await ownerListingApi.submitListing(newListingId);
        }
      }
    } catch (err) {
      if (err.isSubmissionFailure) {
        throw err;
      }
      if (err instanceof FieldFormatError) {
        throw new Error(err.userMessage, { cause: err });
      }
      const fallback = isEdit
        ? 'Failed to update billboard listing.'
        : 'Failed to create billboard listing.';
      throw new Error(apiErrorMessage(err, fallback), { cause: err });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  if (loading || !initialData) {
    return (
      <div className="owner-register-page new-billboard-listing-page" data-testid="listing-loading">
        <div
          className="new-billboard-loading"
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            minHeight: '50vh',
            color: 'var(--text-muted, #888)',
          }}
        >
          <p>Loading billboard details...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="owner-register-page new-billboard-listing-page">
      <RegisterProvider
        key={id ?? 'new'}
        totalSteps={3}
        validate={validate}
        validateSubmit={({ data, showToast }) => {
          if (!isEdit) return true;
          const stagedDeletes = Array.isArray(data.f_stagedDeleteIds) ? data.f_stagedDeleteIds : [];
          const existingDayPhotos = Array.isArray(data.f_existingDayPhotos)
            ? data.f_existingDayPhotos.filter(
                (m) => !stagedDeletes.some((sid) => String(sid) === String(m?.id)),
              )
            : [];
          return validate(3, {
            data: { ...data, f_existingDayPhotos: existingDayPhotos },
            showToast,
          });
        }}
        initialData={initialData}
        onSubmit={onSubmit}
      >
        <RegisterShell
          tagline={isEdit ? 'Edit Billboard Listing' : 'Add New Billboard Listing'}
          steps={STEPS}
          signInTo={ROUTES.ownerListingsTab}
          cancelTo={ROUTES.ownerListingsTab}
        >
          <WizardBody
            isEdit={isEdit}
            listingId={id}
            initialStatus={initialData?.status || stateListing?.status}
            savedAsDraft={savedAsDraft}
          />
        </RegisterShell>
      </RegisterProvider>
    </div>
  );
}

export default NewBillboardListing;
