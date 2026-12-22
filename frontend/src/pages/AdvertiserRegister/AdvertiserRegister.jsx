import { useCallback, useEffect, useRef, useState } from 'react';
import { ROUTES } from '@/lib/routes';
import { RegisterProvider, RegisterShell, useRegister, SuccessScreen } from '@/features/register';
import { Step1, Step2, Step3, /* Step4, Step5, */ Step6, Step7 } from './steps';
import { useAuth } from '@/context/AuthContext';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { mapAdvertiser } from '@/features/auth/registrationMappers';
import { apiErrorMessage } from '@/lib/apiClient';
import {
  isValidCityOrState,
  isValidGst,
  isValidPincode,
  pan as panValidator,
  url as urlValidator,
} from '@/lib/validators';
import {
  saveAdvertiserRegisterDraft,
  loadAdvertiserRegisterDraft,
  migrateAnonAdvertiserDraftToUser,
  clearAdvertiserRegisterDraft,
} from './advertiserDraftStorage';
import './AdvertiserRegister.css';

const STEPS = [
  { title: 'Login Setup', desc: 'Email & password' },
  { title: 'Business Information', desc: 'Company, type, industry' },
  { title: 'Contact Details', desc: 'Primary contact & address' },
  // { title: 'Project Details', desc: 'What you want to advertise' },
  // { title: 'Budget & Quotations', desc: 'Budget range, agency prefs' },
  { title: 'Verification & Attachments', desc: 'GST, PAN, brand files' },
  { title: 'Review & Submit', desc: 'Final check, terms' },
];

const timelineIcon = (paths) => (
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
    title: 'Under Review',
    text: 'Our team verifies your business and requirement details — usually within 24 hours.',
    icon: timelineIcon(
      <>
        <circle cx="12" cy="12" r="10" />
        <polyline points="12 6 12 12 16 14" />
      </>,
    ),
  },
  {
    title: 'Goes Live',
    text: 'Once approved, your requirement becomes visible to matching agencies on AdBasket.',
    icon: timelineIcon(
      <>
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </>,
    ),
  },
  {
    title: 'Receive Quotations',
    text: 'Agencies matching your filters submit proposals — compare and award from your dashboard.',
    icon: timelineIcon(<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />),
  },
];

// eslint-disable-next-line react-refresh/only-export-components
export function validate(step, { data, selections, showToast, user }) {
  const d = (k) => String(data[k] ?? '').trim();
  const fail = (msg) => {
    showToast(msg, 'error');
    return false;
  };

  if (step === 1) {
    const pw = data.f_password ?? '';
    const confirm = data.f_confirmPassword ?? '';
    if (!user) {
      // Anonymous: creating the account here — email + password required.
      const email = d('f_loginEmail');
      if (!email || !email.includes('@') || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        return fail('Please enter a valid email address.');
      if (email.length > 180) return fail('Email address must be at most 180 characters.');
      if (
        String(data.f_verifiedLoginEmail ?? '')
          .trim()
          .toLowerCase() !== email.toLowerCase()
      )
        return fail('Please verify your email address with OTP before continuing.');
      if (!pw) return fail('Please set a password for your account.');
      if (pw.length < 8) return fail('Password must be at least 8 characters long.');
      if (pw.length > 72) return fail('Password must be at most 72 characters long.');
      if (!/[A-Z]/.test(pw)) return fail('Password must contain at least one uppercase letter.');
      if (!/[0-9]/.test(pw)) return fail('Password must contain at least one number.');
      if (!/[^A-Za-z0-9]/.test(pw))
        return fail('Password must contain at least one special symbol.');
      if (pw !== confirm)
        return fail('Passwords do not match. Please re-enter your password to confirm.');
    } else if (!user.hasPassword && pw) {
      // Google account setting an optional password — validate only if one was typed.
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
    if (!d('f_businessType')) return fail('Please select a business type.');
    if ((selections.industries ?? []).length === 0)
      return fail('Please select at least one industry category.');
    if (d('f_website') && urlValidator()(d('f_website')))
      return fail('Enter a valid URL (https://…).');
  }
  if (step === 3) {
    if (!d('f_firstName')) return fail("Please enter the contact person's name.");
    if (d('f_firstName').length > 80) return fail('First name must be at most 80 characters.');
    if (!d('f_desig')) return fail('Please enter a designation.');
    if (
      !d('f_email') ||
      !d('f_email').includes('@') ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d('f_email'))
    )
      return fail('Please enter a valid email address.');
    if (d('f_email').length > 180) return fail('Email address must be at most 180 characters.');
    const phoneDigits = d('f_phone').replace(/\D/g, '');
    if (phoneDigits.length !== 10) return fail('Please enter a valid 10-digit mobile number.');
    if (data.f_loginEmail || user) {
      const contactLower = d('f_email').toLowerCase();
      const loginVerified =
        String(data.f_verifiedLoginEmail ?? '')
          .trim()
          .toLowerCase() === contactLower;
      const contactVerified =
        String(data.f_verifiedContactEmail ?? '')
          .trim()
          .toLowerCase() === contactLower;
      const authVerified = Boolean(user?.email && user.email.trim().toLowerCase() === contactLower);
      if (!loginVerified && !contactVerified && !authVerified)
        return fail('Please verify your contact email with OTP before continuing.');
      const phoneVerified = Boolean(
        data.f_phoneVerified && (!data.f_verifiedPhone || data.f_verifiedPhone === phoneDigits),
      );
      if (!phoneVerified)
        return fail('Please verify your mobile number with OTP before continuing.');
    }
    if (!d('f_addressLine1')) return fail('Please enter your address.');
    if (d('f_addressLine1').length > 300 || d('f_addressLine2').length > 300)
      return fail('Address lines must be at most 300 characters.');
    if (!d('f_city')) return fail('Please enter your city.');
    if (!isValidCityOrState(d('f_city')))
      return fail('Please enter a valid city name (letters and spaces only).');
    if (!d('f_state')) return fail('Please enter your state.');
    if (!isValidCityOrState(d('f_state')))
      return fail('Please enter a valid state name (letters and spaces only).');
    if (!d('f_pincode')) return fail('Please enter your pincode.');
    if (!isValidPincode(d('f_pincode')))
      return fail('Please enter a valid 6-digit PIN code (cannot start with 0).');
  }
  /*
  if (step === 4) {
    if (!d('f_projectTitle')) return fail('Please enter a project title.');
    if (!d('f_projectDesc')) return fail('Please describe your project.');
    if (!d('f_targetAudience')) return fail('Please describe your target audience.');
    if (!d('f_targetLocation')) return fail('Please enter a target location.');
    if (!d('f_startDate')) return fail('Please select an expected start date.');
    if (!d('f_endDate')) return fail('Please select an expected end date.');
    if (d('f_startDate') && d('f_endDate') && d('f_endDate') < d('f_startDate'))
      return fail('End date must be on or after start date.');
    if (!d('f_duration')) return fail('Please select a project duration.');
  }
  if (step === 5) {
    if (!d('f_budgetMinValue')) return fail('Please enter a minimum budget.');
    if (!d('f_budgetMaxValue')) return fail('Please enter a maximum budget.');
    if (!d('f_quoteCount')) return fail('Please select the number of quotations required.');
    if ((selections.agencyPref ?? []).length === 0)
      return fail('Please select at least one agency preference.');
  }
  */
  if (step === 4) {
    const gst = d('f_gst');
    if (gst && !isValidGst(gst)) return fail('Please enter a valid 15-character GSTIN.');
    const pan = d('f_pan');
    if (pan && panValidator()(pan)) return fail('Enter a valid PAN (e.g. AAAAA0000A).');
  }
  return true;
}

function validateSubmit({ data, showToast }) {
  if (!data.f_termsAccept) {
    showToast('Please accept the Terms & Conditions to continue.', 'error');
    return false;
  }
  return true;
}

const STEP_COMPONENTS = [Step1, Step2, Step3, /* Step4, Step5, */ Step6, Step7];

function PostRegistrationUploads({ items, onUpdateItem }) {
  const retryUpload = useCallback(
    async (item) => {
      onUpdateItem(item.category, { status: 'uploading', error: '' });
      try {
        await advertiserApi.uploadMedia(item.category, item.file, item.uploadId);
        onUpdateItem(item.category, { status: 'uploaded', error: '' });
      } catch (err) {
        onUpdateItem(item.category, {
          status: 'failed',
          error: apiErrorMessage(err, 'Upload failed. Please retry.'),
        });
      }
    },
    [onUpdateItem],
  );

  if (!items.length) return null;

  return (
    <div
      style={{
        maxWidth: 460,
        margin: '0 auto 20px',
        padding: 16,
        border: '1px solid var(--border)',
        borderRadius: 12,
        textAlign: 'left',
        display: 'grid',
        gap: 10,
      }}
    >
      <div style={{ fontSize: 13, fontWeight: 600 }}>Brand File Uploads</div>
      {items.map((item) => (
        <div
          key={item.category}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            fontSize: 12.5,
          }}
        >
          <div>
            <div>{item.label}</div>
            <div style={{ color: 'var(--ink-faint)', fontSize: 11.5 }}>{item.file.name}</div>
            {item.error && (
              <div style={{ color: '#b91c1c', fontSize: 11.5 }}>{item.error}</div>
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
              onClick={() => retryUpload(item)}
            >
              Retry
            </button>
          )}
        </div>
      ))}
      {items.some((i) => i.status === 'failed') && (
        <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>
          Your account is already created. You can retry above or finish uploads later in{' '}
          <strong>Dashboard → Settings</strong>.
        </div>
      )}
    </div>
  );
}

function WizardBody({ uploadItems, onUpdateUploadItem }) {
  const { currentStep, submitted } = useRegister();
  if (submitted) {
    return (
      <>
        <SuccessScreen
          accent="var(--saffron)"
          title="You're"
          titleEm="all set"
          desc="Your account is created and your requirement is submitted for review."
          timeline={SUCCESS_TIMELINE}
          dashboardTo={ROUTES.advertiserDashboard}
          dashboardLabel="Go to My Dashboard"
        />
        <PostRegistrationUploads items={uploadItems} onUpdateItem={onUpdateUploadItem} />
      </>
    );
  }
  const Step = STEP_COMPONENTS[currentStep - 1];
  return <Step />;
}

function DraftAndAuthSync({ user }) {
  const { data, selections, submitted, replaceData, replaceSelections } = useRegister();
  const prevUserIdRef = useRef(user?.id ?? null);
  const skipNextSaveRef = useRef(false);

  useEffect(() => {
    const prevId = prevUserIdRef.current;
    const nextId = user?.id ?? null;
    if (prevId === nextId) return;
    prevUserIdRef.current = nextId;

    if (prevId == null && nextId != null && user) {
      const userDraft =
        migrateAnonAdvertiserDraftToUser(nextId) || loadAdvertiserRegisterDraft(nextId);
      skipNextSaveRef.current = true;
      replaceData({
        ...(userDraft?.fields || {}),
        f_loginEmail: user.email || '',
        f_email: userDraft?.fields?.f_email || user.email || '',
        f_firstName: userDraft?.fields?.f_firstName || user.firstName || '',
      });
      replaceSelections(userDraft?.selections || {});
    } else if (prevId != null && nextId == null) {
      skipNextSaveRef.current = true;
    }
  }, [user, replaceData, replaceSelections]);

  useEffect(() => {
    if (submitted) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    saveAdvertiserRegisterDraft(data, selections, user?.id ?? null);
  }, [data, selections, user?.id, submitted]);

  return null;
}

export function AdvertiserRegister() {
  const { registerAdvertiser, user } = useAuth();
  const [uploadItems, setUploadItems] = useState([]);

  const updateUploadItem = useCallback((category, patch) => {
    setUploadItems((prev) =>
      prev.map((item) => (item.category === category ? { ...item, ...patch } : item)),
    );
  }, []);

  const savedDraft = loadAdvertiserRegisterDraft(user?.id ?? null);
  const prefill = {
    ...(savedDraft?.fields || {}),
    ...(user
      ? {
          f_loginEmail: user.email,
          f_email: savedDraft?.fields?.f_email || user.email,
          f_firstName: savedDraft?.fields?.f_firstName || user.firstName || '',
        }
      : {}),
  };
  const onSubmit = async ({ data, selections }) => {
    try {
      await registerAdvertiser(mapAdvertiser(data, selections));
      clearAdvertiserRegisterDraft();
    } catch (err) {
      throw new Error(apiErrorMessage(err), { cause: err });
    }

    // Queue post-201 uploads so registration never re-runs (409) if an upload fails.
    const makeUploadId = (prefix) =>
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const queued = [];
    const fileMappings = [
      ['f_logoFile', 'LOGO', 'Brand Logo', 'logo'],
      ['f_companyProfileFile', 'COMPANY_PROFILE', 'Company Profile / Brochure', 'doc'],
      ['f_regCertificateFile', 'REG_CERTIFICATE', 'Company Registration Certificate', 'reg'],
      ['f_msmeCertificateFile', 'MSME_CERTIFICATE', 'MSME Certificate', 'msme'],
    ];
    for (const [fieldKey, category, label, prefix] of fileMappings) {
      if (data[fieldKey] instanceof File) {
        queued.push({
          category,
          label,
          file: data[fieldKey],
          uploadId: makeUploadId(prefix),
          status: 'uploading',
          error: '',
        });
      }
    }

    if (queued.length > 0) {
      setUploadItems(queued);
      queued.forEach((item) => {
        advertiserApi
          .uploadMedia(item.category, item.file, item.uploadId)
          .then(() => {
            updateUploadItem(item.category, { status: 'uploaded', error: '' });
          })
          .catch((err) => {
            updateUploadItem(item.category, {
              status: 'failed',
              error: apiErrorMessage(err, 'Upload failed. Please retry.'),
            });
          });
      });
    }
  };
  return (
    <div className="advertiser-register-page">
      <RegisterProvider
        totalSteps={5}
        validate={(step, ctx) => validate(step, { ...ctx, user })}
        validateSubmit={validateSubmit}
        initialData={prefill}
        initialSelections={savedDraft?.selections}
        onSubmit={onSubmit}
      >
        <DraftAndAuthSync user={user} />
        <RegisterShell
          tagline="Advertiser Registration"
          steps={STEPS}
          signInTo={ROUTES.advertisers}
          cancelTo={ROUTES.advertisers}
          onCancel={clearAdvertiserRegisterDraft}
        >
          <WizardBody uploadItems={uploadItems} onUpdateUploadItem={updateUploadItem} />
        </RegisterShell>
      </RegisterProvider>
    </div>
  );
}

export default AdvertiserRegister;
