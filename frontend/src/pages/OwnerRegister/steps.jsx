import { useState, useMemo } from 'react';
import { cn } from '@/lib/cn';
import * as v from '@/lib/validators';
import { useAuth } from '@/context/AuthContext';
import { MAX_VIDEO_LABEL, VIDEO_ACCEPT_TYPES } from '@/lib/config';
import {
  useRegister,
  usePincode,
  useFieldError,
  FieldError,
  Field,
  FormSection,
  FormRow,
  StepHeader,
  RegNav,
  TermsRow,
  SignedInBanner,
} from '@/features/register';
import {
  OtpBoxes,
  PasswordRulesField,
  ConfirmPwField,
  TypeGrid,
  SelectWithOther,
  OwnershipOptions,
  ApprovalOptions,
  UploadZone,
  MinBookingInput,
  getUploadItemFilename,
} from './widgets';
import { AvailabilityCalendar, PricingTable, MapPin } from './calendar';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal/ImageLightboxModal';

const TOTAL = 7;

const typeIcon = (paths) => (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {paths}
  </svg>
);

// eslint-disable-next-line react-refresh/only-export-components
export const TYPE_OPTIONS = [
  {
    code: 'STATIC_HOARDING',
    label: 'Static Hoarding',
    icon: typeIcon(
      <>
        <rect x="3" y="3" width="18" height="18" rx="1" />
        <path d="M3 12h18M12 3v18" />
      </>,
    ),
  },
  {
    code: 'LED_DIGITAL',
    label: 'LED Digital',
    icon: typeIcon(
      <>
        <path d="M12 2a7 7 0 0 1 7 7c0 2.38-1.19 4.47-3 5.74V17a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1v-2.26C6.19 13.47 5 11.38 5 9a7 7 0 0 1 7-7z" />
        <line x1="9" y1="21" x2="15" y2="21" />
        <line x1="10" y1="17" x2="14" y2="17" />
      </>,
    ),
  },
  {
    code: 'UNIPOLE',
    label: 'Unipole',
    icon: typeIcon(
      <>
        <line x1="12" y1="2" x2="12" y2="22" />
        <rect x="7" y="4" width="10" height="8" rx="1" />
      </>,
    ),
  },
  {
    code: 'GANTRY',
    label: 'Gantry',
    icon: typeIcon(<path d="M3 6h18M3 12h18M3 18h18" />),
  },
  {
    code: 'BUS_SHELTER',
    label: 'Bus Shelter',
    icon: typeIcon(
      <>
        <rect x="2" y="8" width="20" height="10" rx="1" />
        <path d="M8 8V6M16 8V6" />
      </>,
    ),
  },
  {
    code: 'KIOSK',
    label: 'Kiosk',
    icon: typeIcon(
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4l3 3" />
      </>,
    ),
  },
  {
    code: 'DIGITAL_SCREEN',
    label: 'Digital Screen',
    icon: typeIcon(
      <>
        <rect x="2" y="3" width="20" height="14" rx="2" />
        <path d="M8 21h8M12 17v4" />
      </>,
    ),
  },
  {
    code: 'OTHER',
    label: 'Other',
    icon: typeIcon(
      <>
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="8" x2="12" y2="12" />
        <line x1="12" y1="16" x2="12.01" y2="16" />
      </>,
    ),
  },
];

const FACING = [
  'North',
  'North-East',
  'East',
  'South-East',
  'South',
  'South-West',
  'West',
  'North-West',
];
const TRAFFIC = [
  'City / Urban',
  'Highway',
  'Commercial Zone',
  'Residential Area',
  'Industrial',
  { value: 'other', label: 'Other' },
];
const AUDIENCE = [
  'IT Crowd / Tech Professionals',
  'Commuters',
  'Highway Travelers',
  'Local Residents',
  'Shoppers',
  'Students',
  'Mixed',
  { value: 'other', label: 'Other' },
];

const OWNERSHIP = [
  {
    value: 'owned',
    label: 'Owned',
    desc: 'You own the structure completely',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    value: 'leased',
    label: 'Leased / Rented',
    desc: 'You use the property on rent',
    icon: (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
        <circle cx="12" cy="10" r="3" />
      </svg>
    ),
  },
];
const APPROVAL = [
  { value: 'approved', text: 'Yes — Approved (Government approval obtained)' },
  { value: 'pending', text: 'No — Pending (Application submitted, awaiting approval)' },
  { value: 'na', text: 'Not Applicable (Private property, no municipal approval needed)' },
];

/* ── STEP 1 ── */
export function Step1() {
  const { field, setField } = useRegister();
  const { isAuthenticated, user } = useAuth();
  const phoneLocked = isAuthenticated && Boolean(user?.phone && String(user.phone).trim());
  const phone = field('f_phone').replace(/\D/g, '');
  const phoneErr = useFieldError('f_phone', [
    v.required('Please enter your mobile number.'),
    v.phone(),
  ]);
  return (
    <div className="step-panel active">
      <StepHeader
        step={1}
        total={TOTAL}
        heading="Personal"
        headingEm="Information"
        sub={
          isAuthenticated
            ? 'Your account is ready — just a few details to complete your owner profile.'
            : 'Your login details are secure & kept private.'
        }
      />
      {isAuthenticated && <SignedInBanner user={user} />}
      <FormSection title="Mobile Number Verification">
        <div className="form-group">
          <label>
            Mobile Number <span className="req">*</span>
          </label>
          <PhoneInput
            invalidClass={phoneErr.invalidClass}
            onBlur={phoneErr.onBlur}
            readOnly={phoneLocked}
          />
          {phoneErr.show ? (
            <FieldError show={phoneErr.show} error={phoneErr.error} />
          ) : (
            <div className={cn('form-hint', phone.length === 10 && 'success')}>
              {phoneLocked
                ? 'Linked to your account; add a separate business phone in Step 2 if needed.'
                : phone.length === 10
                  ? 'Looks good — verify your number below.'
                  : 'Enter your 10-digit mobile number'}
            </div>
          )}
          <OtpBoxes
            channel="phone"
            disabled={phone.length !== 10}
            dest={() => `+91 ${phone || 'your number'}`}
          />
        </div>
      </FormSection>

      <FormSection title="Email Address">
        {!isAuthenticated ? (
          <div className="form-group">
            <Field
              name="f_email"
              type="email"
              label="Email Address"
              required="Please enter your email address."
              maxLength={180}
              rules={[v.maxLength(180, 'Email must be at most 180 characters.')]}
              placeholder="rajesh@sharmaoutdoor.com"
              hint="This will be your login ID"
              groupStyle={{ marginBottom: 8 }}
              onChange={(e) => {
                const next = e.target.value;
                if (next !== field('f_email') && field('f_emailVerified')) {
                  setField('f_emailVerified', false);
                }
              }}
            />
            <OtpBoxes
              channel="email"
              disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(field('f_email').trim())}
              dest={() => field('f_email').trim() || 'your email'}
            />
          </div>
        ) : (
          <div className="form-group">
            <label>
              Email Address <span className="req">*</span>
            </label>
            <input
              type="email"
              className="form-control"
              value={user?.email || field('f_email')}
              readOnly
              aria-readonly="true"
            />
            <div className="form-hint" style={{ marginBottom: 8 }}>
              Linked to your account — verify your email below.
            </div>
            <OtpBoxes
              channel="email"
              dest={() => user?.email || field('f_email').trim() || 'your email'}
            />
          </div>
        )}
      </FormSection>

      <FormSection title="Your Name">
        <FormRow>
          <Field
            name="f_firstName"
            label="First Name"
            required="Please enter your first name."
            maxLength={80}
            rules={[v.maxLength(80, 'First name must be at most 80 characters.')]}
            placeholder="Rajesh"
          />
          <Field
            name="f_lastName"
            label="Last Name"
            required="Please enter your last name."
            maxLength={80}
            rules={[v.maxLength(80, 'Last name must be at most 80 characters.')]}
            placeholder="Sharma"
          />
        </FormRow>
      </FormSection>

      {!isAuthenticated && (
        <FormSection title="Set a Password">
          <PasswordRulesField
            name="f_password"
            placeholder="Min 8 chars, uppercase, number, symbol"
          />
          <ConfirmPwField name="f_confirmPassword" placeholder="Re-enter password" />
        </FormSection>
      )}

      <RegNav
        showBack={false}
        nextLabel="Continue to Business Info"
        saveHint="Progress auto-saved"
      />
    </div>
  );
}

function PhoneInput({ invalidClass, onBlur, readOnly = false }) {
  const { field, setField } = useRegister();
  return (
    <div className="phone-wrap">
      <span className="phone-prefix">+91</span>
      <input
        type="tel"
        className={cn('form-control', invalidClass)}
        placeholder="98765 43210"
        maxLength={10}
        readOnly={readOnly}
        aria-readonly={readOnly || undefined}
        value={field('f_phone')}
        onChange={(e) => {
          if (readOnly) return;
          const next = e.target.value.replace(/\D/g, '').slice(0, 10);
          if (next !== field('f_phone')) {
            setField('f_phone', next);
            if (field('f_phoneVerified')) {
              setField('f_phoneVerified', false);
            }
          }
        }}
        onBlur={onBlur}
      />
    </div>
  );
}

/* ── STEP 2 ── */
export function Step2() {
  const biz = usePincode('f_bizPin', 'f_bizCity', 'f_bizState');
  const cityErr = useFieldError('f_bizCity', [
    v.required('Please enter your city.'),
    v.city(),
  ]);
  const stateErr = useFieldError('f_bizState', [
    v.required('Please enter your state.'),
    v.state(),
  ]);
  const companyPhoneErr = useFieldError('f_companyPhone', [
    v.telephone(),
    v.maxLength(20, 'Phone number must be at most 20 characters.'),
  ]);
  const { field, setField } = useRegister();

  return (
    <div className="step-panel active">
      <StepHeader
        step={2}
        total={TOTAL}
        heading="Business"
        headingEm="Information"
        sub="Your company details for verification. These are kept private from advertisers."
      />
      <FormSection title="Company Identity">
        <Field
          name="f_companyName"
          label="Company / Agency Name"
          required="Please enter your company name."
          maxLength={150}
          rules={[v.maxLength(150, 'Company name must be at most 150 characters.')]}
          placeholder="Sharma Outdoor Advertising Pvt. Ltd."
        />
        <FormRow>
          <Field
            name="f_companyReg"
            label="Company Registration Number"
            optional
            maxLength={21}
            rules={[v.companyReg()]}
            placeholder="U74999MH2020PTC123456"
          />
          <div className="form-group">
            <label htmlFor="f_companyPhone">
              Company Phone <span className="opt">(optional)</span>
            </label>
            <div className="phone-wrap">
              <span className="phone-prefix">+91</span>
              <input
                id="f_companyPhone"
                type="text"
                name="f_companyPhone"
                maxLength={20}
                className={cn('form-control', companyPhoneErr.invalidClass)}
                placeholder="20 2222 3333 or 98765 43210"
                value={field('f_companyPhone')}
                onChange={(e) => setField('f_companyPhone', e.target.value)}
                onBlur={companyPhoneErr.onBlur}
              />
            </div>
            {companyPhoneErr.show ? (
              <FieldError show={companyPhoneErr.show} error={companyPhoneErr.error} />
            ) : (
              <div className="form-hint">Landline or mobile phone number</div>
            )}
          </div>
        </FormRow>
        <Field
          name="f_gst"
          label={
            <>
              GST Number <span className="opt">Optional — boosts trust</span>
            </>
          }
          maxLength={15}
          placeholder="27AAPFU0939F1Z5"
          hint="Format: 27XXXXXXXXXX1Z5 (15 characters)"
          rules={[v.gst()]}
          onChange={(e) => setField('f_gst', e.target.value.toUpperCase())}
        />
      </FormSection>

      <FormSection title="Office Address">
        <Field
          name="f_bizAddr1"
          label="Address Line 1"
          required="Please enter your office address."
          maxLength={300}
          rules={[v.maxLength(300, 'Address line 1 must be at most 300 characters.')]}
          placeholder="Office / Shop No., Building Name"
        />
        <Field
          name="f_bizAddr2"
          label="Address Line 2"
          optional
          maxLength={300}
          rules={[v.maxLength(300, 'Address line 2 must be at most 300 characters.')]}
          placeholder="Street, Area, Colony"
        />
        <div className="form-group">
          <label>
            Pincode <span className="req">*</span>
          </label>
          <input
            type="text"
            className={cn('form-control', biz.err.invalidClass)}
            placeholder="411001"
            maxLength={6}
            value={biz.val}
            onChange={(e) => biz.set(e.target.value)}
            onBlur={biz.onBlur}
          />
          <div className={cn('pincode-autofill', biz.status && 'show')}>{biz.status}</div>
          <FieldError show={biz.err.show} error={biz.err.error} />
        </div>
        <FormRow>
          <div className="form-group">
            <label>
              City <span className="req">*</span>
              {biz.autoFilled && (
                <span className="opt" style={{ marginLeft: 6, color: 'var(--teal)' }}>
                  (Auto-filled)
                </span>
              )}
            </label>
            <input
              type="text"
              className={cn('form-control', cityErr.invalidClass, biz.autoFilled && 'locked-field')}
              placeholder="Pune"
              maxLength={50}
              value={field('f_bizCity')}
              onChange={(e) => setField('f_bizCity', e.target.value)}
              onBlur={cityErr.onBlur}
              readOnly={biz.autoFilled}
              aria-readonly={biz.autoFilled || undefined}
            />
            <FieldError show={cityErr.show} error={cityErr.error} />
          </div>
          <div className="form-group">
            <label>
              State <span className="req">*</span>
              {biz.autoFilled && (
                <span className="opt" style={{ marginLeft: 6, color: 'var(--teal)' }}>
                  (Auto-filled)
                </span>
              )}
            </label>
            <input
              type="text"
              className={cn(
                'form-control',
                stateErr.invalidClass,
                biz.autoFilled && 'locked-field',
              )}
              placeholder="Maharashtra"
              maxLength={50}
              value={field('f_bizState')}
              onChange={(e) => setField('f_bizState', e.target.value)}
              onBlur={stateErr.onBlur}
              readOnly={biz.autoFilled}
              aria-readonly={biz.autoFilled || undefined}
            />
            <FieldError show={stateErr.show} error={stateErr.error} />
          </div>
        </FormRow>
      </FormSection>

      <RegNav nextLabel="Continue to Billboard Details" />
    </div>
  );
}
/* ── STEP 3 ── */
export function Step3() {
  const bb = usePincode('f_bbPin', 'f_bbCity', 'f_bbState', 'f_bbArea');
  const cityErr = useFieldError('f_bbCity', [
    v.required('Please enter the billboard city.'),
    v.city(),
  ]);
  const stateErr = useFieldError('f_bbState', [
    v.required('Please enter the billboard state.'),
    v.state(),
  ]);
  const { field, setField } = useRegister();

  return (
    <div className="step-panel active">
      <StepHeader
        step={3}
        total={TOTAL}
        heading="Billboard"
        headingEm="Details"
        sub="Begin with one billboard. You can add more later."
      />
      <FormSection title="Location">
        <Field
          name="f_bbName"
          label="Billboard Name / Title"
          required="Please enter a billboard name."
          maxLength={150}
          rules={[v.maxLength(150, 'Billboard name must be at most 150 characters.')]}
          placeholder="e.g., Andheri Flyover — West Side Hoarding"
        />
        <Field
          name="f_bbAddr"
          label="Address / Street Name"
          required="Please enter the billboard address."
          maxLength={300}
          rules={[v.maxLength(300, 'Address must be at most 300 characters.')]}
          placeholder="Road / Street / Highway name"
        />
        <Field
          name="f_bbLandmark"
          label="Nearby Landmark"
          optional
          maxLength={200}
          rules={[v.maxLength(200, 'Landmark must be at most 200 characters.')]}
          placeholder="e.g., Andheri Station flyover"
        />
        <div className="form-group">
          <label>
            Billboard Pincode <span className="req">*</span>
          </label>
          <input
            type="text"
            className={cn('form-control', bb.err.invalidClass)}
            placeholder="400053"
            maxLength={6}
            value={bb.val}
            onChange={(e) => bb.set(e.target.value)}
            onBlur={bb.onBlur}
          />
          <div className={cn('pincode-autofill', bb.status && 'show')}>{bb.status}</div>
          <FieldError show={bb.err.show} error={bb.err.error} />
        </div>
        <FormRow>
          <div className="form-group">
            <label>
              City <span className="req">*</span>
              {bb.autoFilled && (
                <span className="opt" style={{ marginLeft: 6, color: 'var(--teal)' }}>
                  (Auto-filled)
                </span>
              )}
            </label>
            <input
              type="text"
              className={cn('form-control', cityErr.invalidClass, bb.autoFilled && 'locked-field')}
              placeholder="Mumbai"
              maxLength={50}
              value={field('f_bbCity')}
              onChange={(e) => setField('f_bbCity', e.target.value)}
              onBlur={cityErr.onBlur}
              readOnly={bb.autoFilled}
              aria-readonly={bb.autoFilled || undefined}
            />
            <FieldError show={cityErr.show} error={cityErr.error} />
          </div>
          <div className="form-group">
            <label>
              State <span className="req">*</span>
              {bb.autoFilled && (
                <span className="opt" style={{ marginLeft: 6, color: 'var(--teal)' }}>
                  (Auto-filled)
                </span>
              )}
            </label>
            <input
              type="text"
              className={cn('form-control', stateErr.invalidClass, bb.autoFilled && 'locked-field')}
              placeholder="Maharashtra"
              maxLength={50}
              value={field('f_bbState')}
              onChange={(e) => setField('f_bbState', e.target.value)}
              onBlur={stateErr.onBlur}
              readOnly={bb.autoFilled}
              aria-readonly={bb.autoFilled || undefined}
            />
            <FieldError show={stateErr.show} error={stateErr.error} />
          </div>
        </FormRow>
        {bb.areas.length > 0 && (
          <FormRow>
            <div className="form-group">
              <label>
                Area / Locality <span className="opt">(optional)</span>
              </label>
              <select
                className="form-control"
                value={field('f_bbArea') || ''}
                onChange={(e) => setField('f_bbArea', e.target.value)}
              >
                <option value="">Select area / locality…</option>
                {bb.areas.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <div className="form-hint">
                {bb.areas.length} localities found for PIN {bb.val} (India Post).
              </div>
            </div>
            <div className="form-group" />
          </FormRow>
        )}
        <div
          style={{
            background: 'var(--cream-warm)',
            border: '1.5px solid var(--border-strong)',
            borderRadius: 12,
            padding: '16px 18px',
            marginTop: 14,
            marginBottom: 8,
          }}
        >
          <div
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--ink)',
              marginBottom: 6,
              display: 'flex',
              alignItems: 'center',
              gap: 7,
            }}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--teal)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
              <circle cx="12" cy="10" r="3" />
            </svg>
            Pin Your Billboard&apos;s Exact Location
          </div>
          <div
            style={{ fontSize: 12.5, color: 'var(--ink-muted)', marginBottom: 12, lineHeight: 1.6 }}
          >
            The map below is pre-zoomed to your billboard&apos;s pincode. Drag the pin or click on
            the map to mark the exact location of your billboard.
          </div>
          <MapPin />
        </div>
      </FormSection>

      <FormSection title="Structure Type">
        <div className="form-group">
          <label>
            Billboard Type <span className="req">*</span>
          </label>
        </div>
        <TypeGrid name="f_bbType" options={TYPE_OPTIONS} required />
        {v.isOther(field('f_bbType')) && <OtherBillboardTypeField />}
      </FormSection>

      <FormSection last title="Dimensions & Traffic">
        <FormRow>
          <Field
            name="f_bbWidth"
            type="number"
            label="Width (ft)"
            required="Please enter the billboard width."
            badInputMessage="Enter a valid width (whole number, 1–200 ft)."
            minMessage="Width must be at least 1 ft."
            maxMessage="Width cannot exceed 200 ft."
            placeholder="40"
            min="1"
            max="200"
            step="1"
            rules={[v.integer('Width must be a whole number.')]}
            hint="Typical range: 1–200 ft"
          />
          <Field
            name="f_bbHeight"
            type="number"
            label="Height (ft)"
            required="Please enter the billboard height."
            badInputMessage="Enter a valid height (whole number, 1–100 ft)."
            minMessage="Height must be at least 1 ft."
            maxMessage="Height cannot exceed 100 ft."
            placeholder="20"
            min="1"
            max="100"
            step="1"
            rules={[v.integer('Height must be a whole number.')]}
            hint="Typical range: 1–100 ft"
          />
        </FormRow>
        <FormRow>
          <Field
            name="f_bbGroundHeight"
            type="number"
            label="Height from Ground (ft)"
            optional
            badInputMessage="Enter a valid ground height (whole number, 0–300 ft)."
            minMessage="Ground height cannot be negative."
            maxMessage="Ground height cannot exceed 300 ft."
            placeholder="30"
            min="0"
            max="300"
            step="1"
            rules={[v.integer('Ground height must be a whole number.')]}
            hint="Typical range: 0–300 ft"
          />
          <div className="form-group" />
        </FormRow>
        <FormRow>
          <Field
            name="f_facing"
            type="select"
            label="Facing Direction"
            required="Please select a facing direction."
            options={[{ value: '', label: 'Select direction' }, ...FACING]}
          />
          <div className="form-group">
            <label>
              Traffic Type <span className="req">*</span>
            </label>
            <SelectWithOther
              name="f_trafficType"
              otherName="f_trafficOther"
              options={TRAFFIC}
              required
              requiredMessage="Please select a traffic type."
              otherRequiredMessage="Please describe the traffic type."
            />
          </div>
        </FormRow>
        <FormRow>
          <div className="form-group">
            <label>
              Audience Type <span className="req">*</span>
            </label>
            <SelectWithOther
              name="f_audience"
              otherName="f_audienceOther"
              options={AUDIENCE}
              required
              requiredMessage="Please select an audience type."
              otherRequiredMessage="Please describe the audience type."
            />
          </div>
          <FootfallField />
        </FormRow>
      </FormSection>

      <RegNav nextLabel="Continue to Pricing & Availability" />
    </div>
  );
}

function OtherBillboardTypeField() {
  const { field, setField } = useRegister();
  const err = useFieldError('f_bbTypeOther', [
    v.required('Please describe the billboard type.'),
    v.maxLength(120, 'Billboard type must be at most 120 characters.'),
    (val) => (!val || /^[a-zA-Z\s]+$/.test(val) ? null : 'Billboard type must contain letters only.'),
  ]);
  return (
    <div className="form-group" style={{ marginTop: 12 }}>
      <label>
        Specify Billboard Type <span className="req">*</span>
      </label>
      <input
        type="text"
        className={cn('form-control', err.invalidClass)}
        placeholder="e.g., Bridge Panel, Skywalk, Pillar"
        maxLength={120}
        value={field('f_bbTypeOther')}
        onChange={(e) => setField('f_bbTypeOther', e.target.value.replace(/[^a-zA-Z\s]/g, ''))}
        onBlur={err.onBlur}
      />
      <FieldError show={err.show} error={err.error} />
    </div>
  );
}

function FootfallField() {
  const { field, setField } = useRegister();
  const err = useFieldError('f_footfall', [
    v.maxLength(60, 'Daily footfall must be at most 60 characters.'),
  ]);
  return (
    <div className="form-group">
      <label>
        Daily Footfall (approx.) <span className="opt">(optional)</span>
      </label>
      <input
        type="text"
        className={cn('form-control', err.invalidClass)}
        placeholder="e.g., 80,000"
        maxLength={60}
        value={field('f_footfall')}
        onChange={(e) => setField('f_footfall', e.target.value.replace(/[^0-9,]/g, ''))}
        onBlur={err.onBlur}
      />
      <FieldError show={err.show} error={err.error} />
    </div>
  );
}

/* ── STEP 4 ── */
export function Step4() {
  return (
    <div className="step-panel active">
      <StepHeader
        step={4}
        total={TOTAL}
        heading="Pricing &"
        headingEm="Availability"
        sub="Set your rates, packages, and mark your availability calendar."
      />
      <FormSection title="Rate Card">
        <FormRow>
          <Field
            name="f_startPrice"
            type="number"
            validateAs="decimal"
            label="Starting From Price (₹/Day)"
            required="Please enter a starting price."
            badInputMessage="Enter a valid starting price (digits only, e.g. 9500)."
            minMessage="Starting price must be at least ₹100/day."
            maxMessage="Starting price cannot exceed ₹1,00,00,000/day."
            placeholder="9500"
            min="100"
            max="10000000"
            step="0.01"
            rules={[v.maxDecimals(2, 'Starting price can have at most 2 decimal places.')]}
            hint={'₹100 – ₹1,00,00,000 per day. This is the "from" price shown on listings'}
          />
          <MinBookingInput />
        </FormRow>
        <div className="form-group">
          <label>Pricing Packages</label>
          <div className="form-hint" style={{ marginBottom: 10 }}>
            The 1-month base rate is auto-calculated from your daily rate above. All rates are
            editable.
          </div>
        </div>
        <PricingTable />
      </FormSection>

      <FormSection title="Availability Calendar">
        <div className="form-group">
          <div className="form-hint" style={{ marginBottom: 12 }}>
            Mark dates on which your billboard already has reservations or bookings scheduled in
            advance. Click a start date then an end date to block a date range (click any blocked
            date to unblock). Marking advance reservations keeps your availability accurate and
            prevents conflicting bookings.
          </div>
        </div>
        <AvailabilityCalendar />
        <div className="form-group" style={{ marginTop: 16 }}>
          <Field
            name="f_discountNote"
            label="Long-term Discount Note"
            optional
            maxLength={500}
            rules={[v.maxLength(500, 'Discount note must be at most 500 characters.')]}
            placeholder="e.g., Special rates for annual contracts — discuss on connect"
          />
        </div>
      </FormSection>

      <RegNav nextLabel="Continue to Media Uploads" />
    </div>
  );
}

/* ── STEP 5 ── */
const SunIcon = (
  <svg
    width="32"
    height="32"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="5" />
    <line x1="12" y1="1" x2="12" y2="3" />
    <line x1="12" y1="21" x2="12" y2="23" />
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
    <line x1="1" y1="12" x2="3" y2="12" />
    <line x1="21" y1="12" x2="23" y2="12" />
  </svg>
);
const MoonIcon = (
  <svg
    width="32"
    height="32"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);
const GlobeIcon = (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);
const VideoIcon = (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polygon points="23 7 16 12 23 17 23 7" />
    <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
  </svg>
);

const EMPTY_ARRAY = [];

export function Step5() {
  const { field, setField } = useRegister();
  const dayPhotos = field('f_dayPhotos') || EMPTY_ARRAY;
  const nightPhotos = field('f_nightPhotos') || EMPTY_ARRAY;
  const surroundingPhotos = field('f_surroundingPhotos') || EMPTY_ARRAY;
  const video = field('f_video') || EMPTY_ARRAY;
  const selectedCover = field('f_selectedCover') || null;

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxInitialIndex, setLightboxInitialIndex] = useState(0);

  const projectedCoverId = (() => {
    if (selectedCover) return null;
    if (dayPhotos.length > 0) return dayPhotos[0].id;
    return null;
  })();

  const handleSelectCover = (coverTarget) => {
    setField('f_selectedCover', coverTarget);
  };

  const handleRemoveNewFile = (categoryField, itemToRemove) => {
    const currentList = field(categoryField) || [];
    setField(
      categoryField,
      currentList.filter((it) => it.id !== itemToRemove.id),
    );
    if (selectedCover?.type === 'NEW' && selectedCover.uploadId === itemToRemove.id) {
      setField('f_selectedCover', null);
    }
  };

  const allLightboxItems = useMemo(() => {
    const list = [];
    dayPhotos.forEach((f) => list.push({ ...f, type: 'NEW', category: 'DAY_PHOTO' }));
    nightPhotos.forEach((f) => list.push({ ...f, type: 'NEW', category: 'NIGHT_PHOTO' }));
    surroundingPhotos.forEach((f) =>
      list.push({ ...f, type: 'NEW', category: 'SURROUNDING_PHOTO' }),
    );
    video.forEach((f) => list.push({ ...f, type: 'NEW', category: 'VIDEO' }));
    return list;
  }, [dayPhotos, nightPhotos, surroundingPhotos, video]);

  const handleOpenPreview = (item) => {
    const idx = allLightboxItems.findIndex((it) => it.id === item.id);
    setLightboxInitialIndex(idx >= 0 ? idx : 0);
    setLightboxOpen(true);
  };

  return (
    <div className="step-panel active">
      <StepHeader
        step={5}
        total={TOTAL}
        heading="Media"
        headingEm="Uploads"
        sub="Upload clear day and night photos. Geotagged photos increase trust."
      />

      <div
        style={{
          background: 'linear-gradient(135deg,var(--teal-light),var(--cream-warm))',
          border: '1.5px solid rgba(8,145,178,0.25)',
          borderRadius: 14,
          padding: '18px 20px',
          marginBottom: 28,
          display: 'flex',
          gap: 14,
          alignItems: 'flex-start',
        }}
      >
        <div
          style={{
            flexShrink: 0,
            width: 38,
            height: 38,
            background: 'var(--teal)',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
          </svg>
        </div>
        <div>
          <div
            style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--teal-dark)', marginBottom: 5 }}
          >
            📋 Please read the reference guide before uploading
          </div>
          <div
            style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 400, lineHeight: 1.6 }}
          >
            This guide explains the exact photo angles, shot types, video requirements, and examples
            we expect from you. Following it ensures your listing gets approved faster.
          </div>
          <a
            href="/reference_guide.pdf"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              marginTop: 10,
              background: 'var(--teal)',
              color: 'white',
              textDecoration: 'none',
              fontSize: 12.5,
              fontWeight: 600,
              padding: '8px 16px',
              borderRadius: 8,
            }}
          >
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
            View Media Reference Guide (PDF)
          </a>
        </div>
      </div>

      <FormSection title="Day Photos">
        <UploadZone
          sectionTitle="Day Photos"
          badge={<span className="badge-mandatory">Mandatory · Min 2</span>}
          icon={SunIcon}
          title="Drag & drop or click to browse"
          instruction="Clear angle required"
          formatHint="JPG, PNG · Max 10MB each"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          category="DAY_PHOTO"
          maxCount={10}
          files={dayPhotos}
          onChange={(files) => setField('f_dayPhotos', files)}
          selectedCover={selectedCover}
          onSelectCover={handleSelectCover}
          projectedCoverId={projectedCoverId}
          onPreviewItem={handleOpenPreview}
        />
      </FormSection>
      <FormSection title="Night Photos">
        <UploadZone
          sectionTitle="Night Photos"
          badge={<span className="badge-optional">Optional</span>}
          icon={MoonIcon}
          title="Drag & drop or click to browse"
          instruction="Must show actual illumination"
          formatHint="JPG, PNG · Max 10MB"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          category="NIGHT_PHOTO"
          maxCount={5}
          files={nightPhotos}
          onChange={(files) => setField('f_nightPhotos', files)}
          selectedCover={selectedCover}
          onPreviewItem={handleOpenPreview}
        />
      </FormSection>
      <FormSection last title="Optional Media">
        <UploadZone
          sectionTitle="Surrounding Area Photo"
          badge={<span className="badge-optional">Optional</span>}
          icon={GlobeIcon}
          title="Drag & drop or click to browse"
          instruction="Shows billboard with its surroundings"
          formatHint="JPG, PNG · Max 10MB"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          category="SURROUNDING_PHOTO"
          maxCount={5}
          files={surroundingPhotos}
          onChange={(files) => setField('f_surroundingPhotos', files)}
          selectedCover={selectedCover}
          onPreviewItem={handleOpenPreview}
          style={{ padding: 0 }}
        />
        <UploadZone
          sectionTitle="Short Video"
          badge={<span className="badge-optional">Optional</span>}
          icon={VideoIcon}
          title="Drag & drop or click to browse"
          instruction="Short walkthrough or footage of the billboard"
          formatHint={MAX_VIDEO_LABEL}
          accept={VIDEO_ACCEPT_TYPES}
          category="VIDEO"
          multiple={false}
          single
          maxCount={1}
          files={video}
          onChange={(files) => setField('f_video', files)}
          selectedCover={selectedCover}
          onPreviewItem={handleOpenPreview}
          style={{ marginBottom: 0 }}
        />
      </FormSection>

      <ImageLightboxModal
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        items={allLightboxItems}
        initialIndex={lightboxInitialIndex}
        selectedCover={selectedCover}
        projectedCoverId={projectedCoverId}
        onSetCover={(item) => handleSelectCover({ type: 'NEW', uploadId: item.id })}
        onRemove={(item) => {
          const catField =
            item.category === 'DAY_PHOTO'
              ? 'f_dayPhotos'
              : item.category === 'NIGHT_PHOTO'
                ? 'f_nightPhotos'
                : item.category === 'SURROUNDING_PHOTO'
                  ? 'f_surroundingPhotos'
                  : 'f_video';
          handleRemoveNewFile(catField, item);
        }}
      />

      <RegNav nextLabel="Continue to Legal Data" />
    </div>
  );
}

/* ── STEP 6 ── */
const DocIcon = (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);
const CertIcon = (
  <svg
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <circle cx="12" cy="8" r="6" />
    <path d="M15.477 12.89L17 22l-5-3-5 3 1.523-9.11" />
  </svg>
);

export function Step6() {
  const { field, setField } = useRegister();
  const ownershipDocs = field('f_ownershipDocs') || EMPTY_ARRAY;
  const approvalDocs = field('f_approvalDocs') || EMPTY_ARRAY;

  return (
    <div className="step-panel active">
      <StepHeader
        step={6}
        total={TOTAL}
        heading="Legal"
        headingEm="Data"
        sub="Private document used only for verification."
      />
      <FormSection title="Ownership & Approval">
        <div className="form-group">
          <label>
            Ownership Type <span className="req">*</span>
          </label>
        </div>
        <OwnershipOptions name="f_ownership" options={OWNERSHIP} />
        <div className="form-group">
          <label>
            Government Approval Status <span className="req">*</span>
          </label>
        </div>
        <ApprovalOptions name="f_approval" options={APPROVAL} />
      </FormSection>

      <FormSection title="Licensing & Registration">
        <Field
          name="f_licenseNo"
          label="License Number"
          optional
          maxLength={80}
          rules={[v.maxLength(80, 'License number must be at most 80 characters.')]}
          placeholder="e.g., MCGM/OA/2024/MU-1234"
          hint="Municipal or state advertising license number, if issued"
        />
      </FormSection>

      <FormSection last title="Document Upload">
        <UploadZone
          sectionTitle="Ownership / Lease Document"
          badge={<span className="badge-optional">Optional</span>}
          icon={DocIcon}
          title="Drag & drop or click to browse"
          instruction="Ownership deed or lease agreement"
          formatHint="PDF, JPG, PNG · Max 20MB"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          category="OWNERSHIP_DOC"
          maxCount={1}
          files={ownershipDocs}
          onChange={(files) => setField('f_ownershipDocs', files)}
          multiple={false}
          single
          style={{ padding: 0 }}
        />
        <UploadZone
          sectionTitle="Government Approval Certificate"
          badge={<span className="badge-optional">Optional</span>}
          icon={CertIcon}
          title="Drag & drop or click to browse"
          instruction="Approval certificate or NOC"
          formatHint="PDF, JPG, PNG · Max 20MB"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          category="APPROVAL_DOC"
          maxCount={1}
          files={approvalDocs}
          onChange={(files) => setField('f_approvalDocs', files)}
          multiple={false}
          single
          style={{ marginBottom: 0 }}
        />
      </FormSection>

      <RegNav nextLabel="Review & Submit" />
    </div>
  );
}

/* ── STEP 7 ── */
function ReviewSection({ title, editStep, body }) {
  const { goToStep } = useRegister();
  return (
    <>
      <div
        className="review-section-head"
        style={editStep > 1 ? { borderTop: '1px solid var(--border)' } : undefined}
      >
        <span>{title}</span>
        <button className="review-edit-btn" onClick={() => goToStep(editStep)}>
          Edit →
        </button>
      </div>
      <div className="review-section-body" style={{ overflowWrap: 'anywhere' }}>
        {body || '—'}
      </div>
    </>
  );
}

export function Step7() {
  const { field, submit, submitting, goToStep } = useRegister();
  const { isAuthenticated } = useAuth();
  const v = (n) => String(field(n)).trim();
  const join = (arr) => arr.filter(Boolean).join(' · ');

  const dayCount = (field('f_dayPhotos') || []).length;
  const nightCount = (field('f_nightPhotos') || []).length;
  const surrCount = (field('f_surroundingPhotos') || []).length;
  const videoCount = (field('f_video') || []).length;
  const mediaSummary =
    [
      dayCount ? `${dayCount} daylight photo${dayCount > 1 ? 's' : ''}` : null,
      nightCount ? `${nightCount} night photo${nightCount > 1 ? 's' : ''}` : null,
      surrCount ? `${surrCount} surrounding photo${surrCount > 1 ? 's' : ''}` : null,
      videoCount ? `${videoCount} video` : null,
    ]
      .filter(Boolean)
      .join(', ') || 'No media uploaded';

  return (
    <div className="step-panel active">
      <StepHeader
        step={7}
        total={TOTAL}
        heading="Review &"
        headingEm="Submit"
        sub="Review your submission before sending for verification."
      />
      <div className="review-card">
        <ReviewSection
          title="Personal Information"
          editStep={1}
          body={join([
            [v('f_firstName'), v('f_lastName')].filter(Boolean).join(' '),
            v('f_email'),
            v('f_phone') && `+91 ${v('f_phone')}`,
          ])}
        />
        <ReviewSection
          title="Business Information"
          editStep={2}
          body={join([
            v('f_companyName'),
            v('f_gst'),
            [v('f_bizAddr1'), v('f_bizCity'), v('f_bizState'), v('f_bizPin')]
              .filter(Boolean)
              .join(', '),
          ])}
        />
        <ReviewSection
          title="Billboard Details"
          editStep={3}
          body={join([
            v('f_bbName'),
            [v('f_bbAddr'), v('f_bbCity'), v('f_bbState')].filter(Boolean).join(', '),
            TYPE_OPTIONS.find((o) => o.code === v('f_bbType'))?.label || v('f_bbType'),
            v('f_bbWidth') && v('f_bbHeight') && `${v('f_bbWidth')} × ${v('f_bbHeight')} ft`,
            v('f_facing'),
          ])}
        />
        <ReviewSection title="Media Uploads" editStep={5} body={mediaSummary} />
        <ReviewSection
          title="Pricing & Availability"
          editStep={4}
          body={(() => {
            const blockedMap = field('f_blockedDates');
            const blockedDays =
              blockedMap && typeof blockedMap === 'object' ? Object.keys(blockedMap).length : 0;
            return join([
              v('f_startPrice') && `From ₹${v('f_startPrice')}/day`,
              v('f_minBookingValue') &&
                `Min booking: ${v('f_minBookingValue')} ${(v('f_minBookingUnit') || 'MONTHS').toLowerCase()}`,
              blockedDays > 0 && `${blockedDays} blocked day${blockedDays === 1 ? '' : 's'}`,
              v('f_discountNote'),
            ]);
          })()}
        />
        <ReviewSection
          title="Legal Data"
          editStep={6}
          body={(() => {
            const ownershipDocNames = (field('f_ownershipDocs') || [])
              .map(getUploadItemFilename)
              .filter(Boolean)
              .join(', ');
            const approvalDocNames = (field('f_approvalDocs') || [])
              .map(getUploadItemFilename)
              .filter(Boolean)
              .join(', ');
            return join([
              v('f_ownership') === 'leased' ? 'Leased / Rented' : 'Owned',
              v('f_licenseNo'),
              `Ownership doc: ${ownershipDocNames || 'None uploaded'}`,
              `Approval doc: ${approvalDocNames || 'None uploaded'}`,
            ]);
          })()}
        />
      </div>

      {!isAuthenticated && !field('f_password') && (
        <div
          className="password-missing-alert"
          role="alert"
          style={{
            background: '#fef2f2',
            border: '1.5px solid #fecaca',
            borderRadius: 10,
            padding: '12px 16px',
            color: '#991b1b',
            fontSize: 13.5,
            marginBottom: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#dc2626"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              style={{ flexShrink: 0 }}
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>
              <strong>Password required:</strong> Please set an account password in Step 1 before
              submitting.
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(1)}
            style={{
              background: '#dc2626',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              padding: '6px 12px',
              fontSize: 12.5,
              fontWeight: 600,
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            Set Password →
          </button>
        </div>
      )}

      <div style={{ marginBottom: 20 }}>
        <TermsRow name="f_termsAccept">
          I confirm that all details provided are accurate and I accept the{' '}
          <a href="#">Terms of Service</a> and <a href="#">Privacy Policy</a>.
        </TermsRow>
      </div>
      <div
        style={{
          fontSize: 12,
          color: 'var(--ink-faint)',
          fontWeight: 300,
          marginBottom: 8,
          padding: '0 4px',
        }}
      >
        Your account will be reviewed within 2–3 business days. You&apos;ll receive an email once
        approved.
      </div>

      <div className="reg-nav">
        <BackButton disabled={submitting} />
        <button className="btn-next btn-submit" onClick={submit} disabled={submitting}>
          {submitting ? 'Creating account & uploading media...' : 'Submit for Verification →'}
        </button>
      </div>
    </div>
  );
}

function BackButton({ disabled }) {
  const { prevStep, submitting } = useRegister();
  return (
    <button className="btn-back" onClick={prevStep} disabled={disabled || submitting}>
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
  );
}
