import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/lib/routes';
import { RegisterProvider, RegisterShell, useRegister, SuccessScreen } from '@/features/register';
import { Step1, Step2, Step3, Step4, Step5, Step6, Step7 } from './steps';
import { useAuth } from '@/context/AuthContext';
import { AuthModalContext } from '@/context/AuthModalContext';
import { AuthModal } from '@/features/auth/AuthModal';
import { Toast } from '@/components/ui/Toast';
import { mapOwner, mapOwnerOnboarding } from '@/features/auth/registrationMappers';
import {
  maxDurationForUnit,
  validatePricingPackages,
} from '@/features/auth/pricingPackageDefaults';
import { apiErrorMessage } from '@/lib/apiClient';
import {
  isOther,
  isBlank,
  isValidPincode,
  isValidCompanyReg,
  isValidGst,
  isValidCityOrState,
  telephone,
  integer,
  decimalRange,
  maxDecimals,
  FieldFormatError,
} from '@/lib/validators';
import { ownerListingApi } from '@/features/owner/ownerListingApi';
import { planMediaSyncBatches, executeMediaSyncBatches } from '@/features/owner/mediaSyncBatcher';
import { normalizeUploadItem } from './widgets';
import {
  saveOwnerRegisterDraft,
  loadOwnerRegisterDraft,
  migrateAnonDraftToUser,
  clearAnonOwnerDraft,
  clearOwnerRegisterDraft,
} from './ownerDraftStorage';
import './OwnerRegister.css';

const STEPS = [
  { title: 'Personal Information', desc: 'Name, email, phone, password' },
  { title: 'Business Information', desc: 'Company, GST, address' },
  { title: 'Billboard Details', desc: 'Location, type, size, audience' },
  { title: 'Pricing & Availability', desc: 'Rates, packages, calendar' },
  { title: 'Media Uploads', desc: 'Photos with geotag, video' },
  { title: 'Legal Data', desc: 'Ownership, approval, documents' },
  { title: 'Review & Submit', desc: 'Terms, submit for verification' },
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
    title: 'Confirmation email sent',
    text: 'Check your inbox for a confirmation and next steps.',
    icon: tIcon(
      <>
        <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
        <polyline points="22,6 12,13 2,6" />
      </>,
    ),
  },
  {
    title: 'Admin review in progress',
    text: 'Verification takes about 2-3 business days.',
    icon: tIcon(
      <>
        <circle cx="11" cy="11" r="8" />
        <line x1="21" y1="21" x2="16.65" y2="16.65" />
      </>,
    ),
  },
  {
    title: 'Account activated',
    text: 'Once approved, you can start receiving inquiries.',
    icon: tIcon(<polyline points="20 6 9 17 4 12" />),
  },
];

// eslint-disable-next-line react-refresh/only-export-components
export function validate(step, { data, showToast, user }) {
  const d = (k) => String(data[k] ?? '').trim();
  const fail = (msg) => {
    showToast(msg, 'error');
    return false;
  };
  if (step === 1) {
    if (d('f_phone').replace(/\D/g, '').length !== 10)
      return fail('Please enter a valid 10-digit mobile number.');
    if (!user) {
      if (!data.f_phoneVerified)
        return fail('Please verify your mobile number with OTP before continuing.');
      if (!d('f_email').includes('@') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d('f_email')))
        return fail('Please enter a valid email address.');
      if (d('f_email').length > 180)
        return fail('Email address must be at most 180 characters.');
      if (!data.f_emailVerified)
        return fail('Please verify your email address with OTP before continuing.');
    }
    if (!d('f_firstName') || !d('f_lastName')) return fail('Please enter your full name.');
    if (d('f_firstName').length > 80 || d('f_lastName').length > 80)
      return fail('First and last name must be at most 80 characters.');
    const pw = data.f_password ?? '';
    const confirm = data.f_confirmPassword ?? '';
    if (!user) {
      if (!pw) return fail('Please set a password for your account.');
      if (pw.length < 8) return fail('Password must be at least 8 characters long.');
      if (pw.length > 72) return fail('Password must be at most 72 characters long.');
      if (!/[A-Z]/.test(pw)) return fail('Password must contain at least one uppercase letter.');
      if (!/[0-9]/.test(pw)) return fail('Password must contain at least one number.');
      if (!/[^A-Za-z0-9]/.test(pw))
        return fail('Password must contain at least one special symbol.');
      if (pw !== confirm)
        return fail('Passwords do not match. Please re-enter your password to confirm.');
    }
  }
  if (step === 2) {
    if (!d('f_companyName')) return fail('Please enter your company name.');
    if (d('f_companyName').length > 150)
      return fail('Company name must be at most 150 characters.');
    if (d('f_companyReg') && !isValidCompanyReg(d('f_companyReg')))
      return fail('Please enter a valid Company Registration / CIN number.');
    if (d('f_companyPhone') && (telephone()(d('f_companyPhone')) || d('f_companyPhone').length > 20))
      return fail('Please enter a valid company phone number.');
    if (d('f_gst') && !isValidGst(d('f_gst')))
      return fail('Please enter a valid 15-character GSTIN.');
    if (!d('f_bizAddr1')) return fail('Please enter your address.');
    if (d('f_bizAddr1').length > 300 || d('f_bizAddr2').length > 300)
      return fail('Address lines must be at most 300 characters.');
    if (!d('f_bizPin')) return fail('Please enter your office pincode.');
    if (!isValidPincode(d('f_bizPin')))
      return fail('Please enter a valid 6-digit office pincode (cannot start with 0).');
    if (!d('f_bizCity')) return fail('Please enter your city.');
    if (!isValidCityOrState(d('f_bizCity')))
      return fail('Please enter a valid city name (letters and spaces only).');
    if (!d('f_bizState')) return fail('Please enter your state.');
    if (!isValidCityOrState(d('f_bizState')))
      return fail('Please enter a valid state name (letters and spaces only).');
  }
  if (step === 3) {
    if (!d('f_bbName')) return fail('Please enter a billboard name.');
    if (d('f_bbName').length > 150)
      return fail('Billboard name must be at most 150 characters.');
    if (!d('f_bbAddr')) return fail('Please enter the billboard address.');
    if (d('f_bbAddr').length > 300)
      return fail('Billboard address must be at most 300 characters.');
    if (d('f_bbLandmark').length > 200)
      return fail('Nearby landmark must be at most 200 characters.');
    if (!d('f_bbPin')) return fail('Please enter the billboard pincode.');
    if (!isValidPincode(d('f_bbPin')))
      return fail('Please enter a valid 6-digit billboard pincode (cannot start with 0).');
    if (!d('f_bbCity')) return fail('Please enter the billboard city.');
    if (!isValidCityOrState(d('f_bbCity')))
      return fail('Please enter a valid billboard city name (letters and spaces only).');
    if (!d('f_bbState')) return fail('Please enter the billboard state.');
    if (!isValidCityOrState(d('f_bbState')))
      return fail('Please enter a valid billboard state name (letters and spaces only).');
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
    if (d('f_footfall').length > 60)
      return fail('Daily footfall must be at most 60 characters.');
  }
  if (step === 4) {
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
  if (step === 6) {
    if (d('f_licenseNo').length > 80)
      return fail('License number must be at most 80 characters.');
  }
  return true;
}

function validateSubmit({ data, showToast, user }) {
  if (!data.f_termsAccept) {
    showToast('Please accept the Terms of Service to continue.', 'error');
    return false;
  }
  if (!user) {
    const pw = data.f_password ?? '';
    const confirm = data.f_confirmPassword ?? '';
    if (!pw) {
      showToast('Please set a password for your account in Step 1 before submitting.', 'error');
      return false;
    }
    if (pw.length < 8) {
      showToast('Password must be at least 8 characters long (set in Step 1).', 'error');
      return false;
    }
    if (pw.length > 72) {
      showToast('Password must be at most 72 characters long (set in Step 1).', 'error');
      return false;
    }
    if (!/[A-Z]/.test(pw)) {
      showToast('Password must contain at least one uppercase letter (set in Step 1).', 'error');
      return false;
    }
    if (!/[0-9]/.test(pw)) {
      showToast('Password must contain at least one number (set in Step 1).', 'error');
      return false;
    }
    if (!/[^A-Za-z0-9]/.test(pw)) {
      showToast('Password must contain at least one special symbol (set in Step 1).', 'error');
      return false;
    }
    if (pw !== confirm) {
      showToast('Passwords do not match. Please verify your password in Step 1.', 'error');
      return false;
    }
  }
  return true;
}

const STEP_COMPONENTS = [Step1, Step2, Step3, Step4, Step5, Step6, Step7];

/**
 * Synchronizes allowlisted wizard fields to sessionStorage and handles anonymous-to-authenticated
 * draft handoff when the user signs in via the in-place AuthModal mid-wizard.
 */
function DraftAndAuthSync({ user, pendingAnonHandoffRef }) {
  const { data, submitted, mergeData, replaceData } = useRegister();
  const prevUserIdRef = useRef(user?.id ?? null);
  const skipNextSaveRef = useRef(false);

  // Handle identity transitions BEFORE saving drafts so pre-transition data is never written
  // under a newly signed-in user's storage key (or leaked back to :anon on logout).
  useEffect(() => {
    const prevId = prevUserIdRef.current;
    const nextId = user?.id ?? null;
    if (prevId === nextId) return;
    prevUserIdRef.current = nextId;

    if (prevId == null && nextId != null && user) {
      const shouldMigrate = Boolean(pendingAnonHandoffRef?.current);
      if (pendingAnonHandoffRef) {
        pendingAnonHandoffRef.current = false;
      }
      const userPhone = (user.phone || '').replace(/\D/g, '').slice(-10);
      const userIdentity = {
        f_email: user.email || '',
        ...(user.firstName ? { f_firstName: user.firstName } : {}),
        ...(user.lastName ? { f_lastName: user.lastName } : {}),
        ...(userPhone.length === 10 ? { f_phone: userPhone } : {}),
      };
      skipNextSaveRef.current = true;
      if (shouldMigrate) {
        const hydrated = migrateAnonDraftToUser(nextId) || loadOwnerRegisterDraft(nextId);
        mergeData({
          f_ownership: 'owned',
          f_approval: 'approved',
          ...(hydrated || {}),
          ...userIdentity,
        });
      } else {
        clearAnonOwnerDraft();
        const userDraft = loadOwnerRegisterDraft(nextId);
        replaceData({
          f_minBookingValue: 1,
          f_minBookingUnit: 'MONTHS',
          f_ownership: 'owned',
          f_approval: 'approved',
          ...(userDraft || {}),
          ...userIdentity,
        });
      }
    } else if (prevId != null && nextId == null) {
      skipNextSaveRef.current = true;
    }
  }, [user, mergeData, replaceData, pendingAnonHandoffRef]);

  // Persist allowlisted non-secret fields whenever wizard state changes (until submitted).
  useEffect(() => {
    if (submitted) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveOwnerRegisterDraft(data, user?.id ?? null);
  }, [data, user?.id, submitted]);

  return null;
}

function WizardBody({ partialFailure, onRetryMedia, retryingMedia }) {
  const { currentStep, submitted } = useRegister();
  if (submitted) {
    if (partialFailure?.stage === 'media' && partialFailure.listingId) {
      const progress = partialFailure.partialUpload;
      const desc = partialFailure.isNonRetryable
        ? partialFailure.message ||
          'One of your files exceeds the server upload size limit. Open your draft listing to replace it.'
        : progress && progress.totalFiles > 0
          ? `Your owner account and billboard draft are saved (${progress.uploadedFiles} of ${progress.totalFiles} files uploaded). Retry the remaining uploads or finish from your listing.`
          : 'Your owner account and billboard draft are saved, but photo upload could not finish. Finish uploading photos to submit your listing for review.';
      return (
        <div>
          <SuccessScreen
            accent="var(--teal)"
            title="Account Activated — Draft Saved"
            desc={desc}
            timeline={SUCCESS_TIMELINE}
            dashboardTo={ROUTES.editBillboardListing(partialFailure.listingId)}
            dashboardLabel="Finish Uploading Photos"
          />
          {!partialFailure.isNonRetryable && onRetryMedia && (
            <div style={{ textAlign: 'center', marginTop: 12 }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={onRetryMedia}
                disabled={retryingMedia}
              >
                {retryingMedia ? 'Retrying Uploads...' : 'Retry Remaining Uploads'}
              </button>
            </div>
          )}
          <div style={{ textAlign: 'center', marginTop: 12 }}>
            <Link to={ROUTES.ownerListingsTab} className="cancel-link">
              Go to My Listings
            </Link>
          </div>
        </div>
      );
    }
    if (partialFailure?.stage === 'submit' || partialFailure?.stage === 'missing_listing') {
      return (
        <SuccessScreen
          accent="var(--teal)"
          title="Account Activated!"
          desc="Your owner account and billboard draft were saved. Open My Listings to review and submit your listing for verification."
          timeline={SUCCESS_TIMELINE}
          dashboardTo={ROUTES.ownerListingsTab}
          dashboardLabel="Go to My Listings"
        />
      );
    }
    return (
      <SuccessScreen
        accent="var(--teal)"
        title="Submitted!"
        desc="Your registration is under review. Our team will verify your business details and listing within 2–3 working days."
        timeline={SUCCESS_TIMELINE}
        dashboardTo={ROUTES.ownerListingsTab}
        dashboardLabel="Go to My Listings"
      />
    );
  }
  const Step = STEP_COMPONENTS[currentStep - 1];
  return <Step />;
}

export function OwnerRegister({ initialData: customInitialData, initialStep = 1 } = {}) {
  const { registerOwner, onboardOwner, clearSessionLocal, user } = useAuth();
  const authModal = useContext(AuthModalContext);
  const navigate = useNavigate();

  const [partialFailure, setPartialFailure] = useState(null);
  const [retryingMedia, setRetryingMedia] = useState(false);
  const [pendingPostLoginRedirect, setPendingPostLoginRedirect] = useState(null);
  const clearedForReLoginRef = useRef(false);
  const modalWasOpenForRedirectRef = useRef(false);
  const pendingAnonHandoffRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const createdListingIdRef = useRef(null);
  const completedUploadIdsRef = useRef(new Set());
  const completedDeleteIdsRef = useRef(new Set());
  const lastMediaPayloadRef = useRef(null);

  // Manage lost-201 post-login redirect: wait for clearSessionLocal() to take effect (user === null),
  // then navigate ONLY once user.role === 'OWNER' is in state; clear immediately on modal close
  // without login OR on sign-in with any non-OWNER account.
  useEffect(() => {
    if (!pendingPostLoginRedirect) {
      clearedForReLoginRef.current = false;
      modalWasOpenForRedirectRef.current = false;
      return;
    }

    if (authModal?.view === 'login') {
      modalWasOpenForRedirectRef.current = true;
    }

    if (!user) {
      clearedForReLoginRef.current = true;
      if (modalWasOpenForRedirectRef.current && authModal && authModal.view === null) {
        setPendingPostLoginRedirect(null);
        clearedForReLoginRef.current = false;
        modalWasOpenForRedirectRef.current = false;
      }
      return;
    }

    if (clearedForReLoginRef.current && user) {
      const target = pendingPostLoginRedirect;
      setPendingPostLoginRedirect(null);
      clearedForReLoginRef.current = false;
      modalWasOpenForRedirectRef.current = false;
      if (user.role === 'OWNER') {
        navigate(target);
      }
    }
  }, [pendingPostLoginRedirect, user, authModal, navigate]);

  const prefill = useMemo(() => {
    const savedDraft = loadOwnerRegisterDraft(user?.id ?? null) || {};
    return {
      f_minBookingValue: 1,
      f_minBookingUnit: 'MONTHS',
      f_ownership: 'owned',
      f_approval: 'approved',
      ...savedDraft,
      ...(user
        ? {
            f_email: user.email,
            f_firstName: savedDraft.f_firstName || user.firstName || '',
            f_lastName: savedDraft.f_lastName || user.lastName || '',
            f_phone: (user.phone || '').replace(/\D/g, '').slice(-10) || savedDraft.f_phone || '',
          }
        : {}),
      ...customInitialData,
    };
    // Initial mount snapshot only (RegisterProvider holds live wizard state).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runMediaSyncAndSubmit = async ({
    listingId,
    allNewFiles,
    selectedCover,
    dayPhotoCount,
    showToast,
  }) => {
    lastMediaPayloadRef.current = {
      listingId,
      allNewFiles,
      selectedCover,
      dayPhotoCount,
      showToast,
    };

    const batches = planMediaSyncBatches({
      items: allNewFiles,
      stagedDeleteIds: [],
      listingStatus: 'DRAFT',
    });

    if (batches.length === 0) {
      return;
    }

    try {
      await executeMediaSyncBatches({
        listingId,
        batches,
        syncMediaFn: ownerListingApi.syncMedia,
        selectedCover,
        completedUploadIds: completedUploadIdsRef.current,
        completedDeleteIds: completedDeleteIdsRef.current,
      });

      setPartialFailure(null);

      if (dayPhotoCount >= 2) {
        try {
          await ownerListingApi.submitListing(listingId);
        } catch (submitErr) {
          console.warn('Auto-submit listing failed after registration:', submitErr);
          setPartialFailure({ listingId, stage: 'submit' });
          if (showToast) {
            showToast(
              'Listing created & photos saved, but submit for review failed. You can submit from My Listings.',
              'warning',
            );
          }
        }
      }
    } catch (mediaErr) {
      console.warn('Post-registration media sync failed:', mediaErr);
      setPartialFailure({
        listingId,
        stage: 'media',
        isNonRetryable: Boolean(mediaErr?.isNonRetryable),
        message: mediaErr?.message,
        partialUpload: mediaErr?.partialUpload,
      });
      if (showToast) {
        const progress = mediaErr?.partialUpload;
        const msg = mediaErr?.isNonRetryable
          ? mediaErr.message
          : progress && progress.uploadedFiles > 0
            ? `Account created, but media upload stopped after ${progress.uploadedFiles} of ${progress.totalFiles} files.`
            : 'Account created, but media upload failed. You can add photos from My Listings.';
        showToast(msg, 'warning');
      }
    }
  };

  const handleRetryMedia = async () => {
    const last = lastMediaPayloadRef.current;
    if (!last || isSubmittingRef.current) return;
    isSubmittingRef.current = true;
    setRetryingMedia(true);
    try {
      await runMediaSyncAndSubmit(last);
    } finally {
      isSubmittingRef.current = false;
      setRetryingMedia(false);
    }
  };

  const onSubmit = async ({ data, showToast }) => {
    if (isSubmittingRef.current) {
      return false;
    }
    isSubmittingRef.current = true;

    try {
      let listingId = createdListingIdRef.current;

      if (!listingId) {
        let authRes;
        try {
          let payload;
          try {
            payload = user ? mapOwnerOnboarding(data) : mapOwner(data);
          } catch (mapErr) {
            if (mapErr instanceof FieldFormatError) {
              throw new Error(mapErr.userMessage, { cause: mapErr });
            }
            throw mapErr;
          }
          if (user) {
            authRes = await onboardOwner(payload);
          } else {
            authRes = await registerOwner(payload);
          }
        } catch (err) {
          // Let RegisterProvider suppress duplicate toast when interceptor already handled session expiry.
          if (err?.isSessionExpired || err?.code === 'SESSION_EXPIRED') {
            throw err;
          }
          if (err?.cause instanceof FieldFormatError) {
            throw err;
          }

          const status = err?.response?.status;
          const errorCode = err?.response?.data?.errorCode;

          // Anonymous dead-end recovery: email already exists -> save draft, arm handoff flag, and open login modal.
          if (!user && status === 409 && errorCode === 'EMAIL_ALREADY_EXISTS') {
            saveOwnerRegisterDraft(data, null);
            pendingAnonHandoffRef.current = true;
            showToast(apiErrorMessage(err), 'error');
            authModal?.openLogin?.();
            return false;
          }

          // Lost-201 retry recovery: backend already promoted user and revoked the old MEMBER refresh token.
          // Clear stale MEMBER session, prompt re-login, and route to My Listings once signed in as OWNER.
          if (user && status === 409 && errorCode === 'ALREADY_REGISTERED') {
            clearSessionLocal?.();
            clearOwnerRegisterDraft();
            showToast(
              'Your owner account is already active. Please sign in again to continue.',
              'info',
            );
            setPendingPostLoginRedirect(ROUTES.ownerListingsTab);
            authModal?.openLogin?.();
            return false;
          }

          throw new Error(apiErrorMessage(err), { cause: err });
        }

        // Account + initial listing are now committed; clear wizard draft immediately.
        clearOwnerRegisterDraft();

        listingId = authRes?.initialListingId;
        if (!listingId) {
          console.warn('Owner onboarding succeeded without initialListingId in response.');
          setPartialFailure({ listingId: null, stage: 'missing_listing' });
          if (showToast) {
            showToast(
              'Account activated! Open My Listings to review and complete your billboard.',
              'warning',
            );
          }
          return;
        }
        createdListingIdRef.current = listingId;
      }

      const dayPhotos = (data.f_dayPhotos || []).map(normalizeUploadItem).filter(Boolean);
      const nightPhotos = (data.f_nightPhotos || []).map(normalizeUploadItem).filter(Boolean);
      const surroundingPhotos = (data.f_surroundingPhotos || [])
        .map(normalizeUploadItem)
        .filter(Boolean);
      const video = (data.f_video || []).map(normalizeUploadItem).filter(Boolean);
      const ownershipDocs = (data.f_ownershipDocs || []).map(normalizeUploadItem).filter(Boolean);
      const approvalDocs = (data.f_approvalDocs || []).map(normalizeUploadItem).filter(Boolean);

      const allNewFiles = [
        ...dayPhotos.map((it) => ({ ...it, category: 'DAY_PHOTO' })),
        ...nightPhotos.map((it) => ({ ...it, category: 'NIGHT_PHOTO' })),
        ...surroundingPhotos.map((it) => ({ ...it, category: 'SURROUNDING_PHOTO' })),
        ...video.map((it) => ({ ...it, category: 'VIDEO' })),
        ...ownershipDocs.map((it) => ({ ...it, category: 'OWNERSHIP_DOC' })),
        ...approvalDocs.map((it) => ({ ...it, category: 'APPROVAL_DOC' })),
      ];

      await runMediaSyncAndSubmit({
        listingId,
        allNewFiles,
        selectedCover: data.f_selectedCover,
        dayPhotoCount: dayPhotos.length,
        showToast,
      });
    } finally {
      isSubmittingRef.current = false;
    }
  };

  return (
    <div className="owner-register-page">
      <RegisterProvider
        totalSteps={7}
        initialStep={initialStep}
        validate={(step, ctx) => validate(step, { ...ctx, user })}
        validateSubmit={(ctx) => validateSubmit({ ...ctx, user })}
        initialData={prefill}
        onSubmit={onSubmit}
      >
        <DraftAndAuthSync user={user} pendingAnonHandoffRef={pendingAnonHandoffRef} />
        <RegisterShell
          tagline="Billboard Owner Registration"
          steps={STEPS}
          signInTo={ROUTES.owners}
          cancelTo={ROUTES.owners}
          onCancel={clearOwnerRegisterDraft}
        >
          <WizardBody
            partialFailure={partialFailure}
            onRetryMedia={handleRetryMedia}
            retryingMedia={retryingMedia}
          />
        </RegisterShell>
      </RegisterProvider>
      {authModal && <AuthModal submitVariant="primary" />}
      <div className="auth-toast-slot">
        <Toast />
      </div>
    </div>
  );
}

export default OwnerRegister;
