import { useState, useMemo } from 'react';
import { cn } from '@/lib/cn';
import * as v from '@/lib/validators';
import { MAX_VIDEO_LABEL, VIDEO_ACCEPT_TYPES } from '@/lib/config';
import {
  useRegister,
  usePincode,
  useFieldError,
  FieldError,
  Field,
  FieldLabel,
  FormSection,
  FormRow,
  StepHeader,
  RegNav,
  WarningBanner,
} from '@/features/register';
import {
  TypeGrid,
  SelectWithOther,
  UploadZone,
  MinBookingInput,
  BOOKING_DURATION_UNITS,
} from '../OwnerRegister/widgets';
import { AvailabilityCalendar, PricingTable, MapPin } from '../OwnerRegister/calendar';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal/ImageLightboxModal';

const TOTAL = 3;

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

function OtherBillboardTypeField() {
  const { field, setField } = useRegister();
  const err = useFieldError('f_bbTypeOther', [
    v.required('Please describe the billboard type.'),
    v.maxLength(120, 'Billboard type must be at most 120 characters.'),
    (val) =>
      !val || /^[a-zA-Z\s]+$/.test(val) ? null : 'Billboard type must contain letters only.',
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

/* ── STEP 1: BILLBOARD DETAILS ── */
export function ListingStep1() {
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
        step={1}
        total={TOTAL}
        heading="Billboard"
        headingEm="Details"
        sub="Enter the location, structure dimensions, and audience specifications for this inventory."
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
            hint="Allowed range: 1–200 ft"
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
            hint="Allowed range: 1–100 ft"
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
            hint="Allowed range: 0–300 ft"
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

/* ── STEP 2: PRICING & AVAILABILITY ── */
export function ListingStep2() {
  return (
    <div className="step-panel active">
      <StepHeader
        step={2}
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
            step="1"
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

/* ── STEP 3: MEDIA UPLOADS ── */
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

export function ListingStep3() {
  const { field, setField, submit, submitting, revealErrors } = useRegister();

  const dayPhotos = field('f_dayPhotos') || EMPTY_ARRAY;
  const nightPhotos = field('f_nightPhotos') || EMPTY_ARRAY;
  const surroundingPhotos = field('f_surroundingPhotos') || EMPTY_ARRAY;
  const video = field('f_video') || EMPTY_ARRAY;

  const existingDayPhotos = field('f_existingDayPhotos') || EMPTY_ARRAY;
  const existingNightPhotos = field('f_existingNightPhotos') || EMPTY_ARRAY;
  const existingSurroundingPhotos = field('f_existingSurroundingPhotos') || EMPTY_ARRAY;
  const existingVideo = field('f_existingVideo') || EMPTY_ARRAY;

  const stagedDeleteIds = field('f_stagedDeleteIds') || EMPTY_ARRAY;
  const selectedCover = field('f_selectedCover') || null;

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxInitialIndex, setLightboxInitialIndex] = useState(0);

  const survivingExistingDayPhotos = existingDayPhotos.filter(
    (m) => !stagedDeleteIds.some((id) => String(id) === String(m.id)),
  );

  const totalSurvivingDayPhotos = survivingExistingDayPhotos.length + dayPhotos.length;
  const status = field('status');
  const isNewListing = !status;
  const isDraft = status === 'DRAFT';
  const submitForReview = Boolean(field('f_submitForReview'));
  const hasMinDayPhotos = totalSurvivingDayPhotos >= 2;
  const isSubmitDisabled = submitting || (isDraft && submitForReview && !hasMinDayPhotos);
  const showNewListingPhotoWarning = !isDraft && revealErrors && !hasMinDayPhotos;

  const hasPendingMediaChanges =
    dayPhotos.length > 0 ||
    nightPhotos.length > 0 ||
    surroundingPhotos.length > 0 ||
    video.length > 0 ||
    stagedDeleteIds.length > 0;

  // Unified projected cover when no cover is explicitly chosen:
  // First surviving existing day photo, or first newly added day photo
  const projectedCoverId = (() => {
    if (selectedCover) return null;
    if (survivingExistingDayPhotos.length > 0) {
      return survivingExistingDayPhotos[0].id;
    }
    if (dayPhotos.length > 0) {
      return dayPhotos[0].id;
    }
    return null;
  })();

  const handleRemoveExisting = (id) => {
    const nextStaged = stagedDeleteIds.some((sId) => String(sId) === String(id))
      ? stagedDeleteIds
      : [...stagedDeleteIds, id];
    setField('f_stagedDeleteIds', nextStaged);
    if (selectedCover?.type === 'EXISTING' && String(selectedCover.id) === String(id)) {
      setField('f_selectedCover', null);
    }
  };

  const handleUndoDelete = (id) => {
    setField(
      'f_stagedDeleteIds',
      stagedDeleteIds.filter((stagedId) => String(stagedId) !== String(id)),
    );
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

  // Compile unified list for full lightbox navigation
  const allLightboxItems = useMemo(() => {
    const list = [];
    existingDayPhotos.forEach((m) => list.push({ ...m, type: 'EXISTING', category: 'DAY_PHOTO' }));
    dayPhotos.forEach((f) => list.push({ ...f, type: 'NEW', category: 'DAY_PHOTO' }));
    existingNightPhotos.forEach((m) =>
      list.push({ ...m, type: 'EXISTING', category: 'NIGHT_PHOTO' }),
    );
    nightPhotos.forEach((f) => list.push({ ...f, type: 'NEW', category: 'NIGHT_PHOTO' }));
    existingSurroundingPhotos.forEach((m) =>
      list.push({ ...m, type: 'EXISTING', category: 'SURROUNDING_PHOTO' }),
    );
    surroundingPhotos.forEach((f) =>
      list.push({ ...f, type: 'NEW', category: 'SURROUNDING_PHOTO' }),
    );
    existingVideo.forEach((m) => list.push({ ...m, type: 'EXISTING', category: 'VIDEO' }));
    video.forEach((f) => list.push({ ...f, type: 'NEW', category: 'VIDEO' }));
    return list;
  }, [
    existingDayPhotos,
    dayPhotos,
    existingNightPhotos,
    nightPhotos,
    existingSurroundingPhotos,
    surroundingPhotos,
    existingVideo,
    video,
  ]);

  const handleOpenPreview = (item) => {
    const idx = allLightboxItems.findIndex((it) => it.id === item.id);
    setLightboxInitialIndex(idx >= 0 ? idx : 0);
    setLightboxOpen(true);
  };

  const handleSelectCover = (coverTarget) => {
    setField('f_selectedCover', coverTarget);
  };

  return (
    <div className="step-panel active">
      <StepHeader
        step={3}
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
            📋 Guidelines for Faster Verification
          </div>
          <div
            style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 400, lineHeight: 1.6 }}
          >
            Upload clear, high-resolution daylight photos (at least 2 required to submit for
            approval). All images are processed securely, downscaled to high definition, and
            GPS/EXIF-stripped.
          </div>
        </div>
      </div>

      {field('status') === 'ACTIVE' && hasPendingMediaChanges && (
        <div style={{ marginBottom: 20 }}>
          <WarningBanner>
            <strong>Live Listing Notice:</strong> You have staged media changes (added or deleted
            files). Saving will unpublish this active billboard from the marketplace and move it to{' '}
            <em>Pending Review</em> until re-verified by an administrator. Reordering media or
            changing the cover photo does not require re-review.
          </WarningBanner>
        </div>
      )}

      {isDraft && (
        <div
          style={{
            background: 'var(--cream-warm)',
            border: '1.5px solid var(--border)',
            borderRadius: 12,
            padding: '14px 18px',
            marginBottom: 20,
          }}
        >
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            <input
              type="checkbox"
              checked={submitForReview}
              onChange={(e) => setField('f_submitForReview', e.target.checked)}
            />
            <span>Submit for Review once saved</span>
          </label>
          <div style={{ fontSize: 12, color: 'var(--ink-muted)', marginTop: 4, marginLeft: 24 }}>
            Check this box to submit your billboard for moderation review (requires at least 2 day
            photos). Leave unchecked to save as draft.
          </div>
          {submitForReview && !hasMinDayPhotos && (
            <div
              style={{
                marginTop: 8,
                marginLeft: 24,
                fontSize: 12,
                color: 'var(--red, #dc2626)',
                fontWeight: 600,
              }}
            >
              ⚠️ At least 2 daylight photos are required to submit for review (currently{' '}
              {totalSurvivingDayPhotos}). Upload more photos below or uncheck to save as draft.
            </div>
          )}
        </div>
      )}

      {/* Reference file notice */}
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
              transition: 'opacity 0.2s',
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
          badge={<span className="badge-mandatory">Min 2 for Verification</span>}
          icon={SunIcon}
          title="Drag & drop or click to browse"
          instruction="Clear angle required"
          formatHint="JPG, PNG · Max 10MB each"
          accept=".jpg,.jpeg,.png,image/jpeg,image/png"
          category="DAY_PHOTO"
          maxCount={10}
          files={dayPhotos}
          onChange={(files) => setField('f_dayPhotos', files)}
          existingFiles={existingDayPhotos}
          onRemoveExisting={handleRemoveExisting}
          selectedCover={selectedCover}
          onSelectCover={handleSelectCover}
          projectedCoverId={projectedCoverId}
          stagedDeleteIds={stagedDeleteIds}
          onUndoDelete={handleUndoDelete}
          onPreviewItem={handleOpenPreview}
        />
        {isNewListing && !hasMinDayPhotos && (
          <div className="form-hint" style={{ marginTop: 10 }}>
            At least 2 daylight photos are required for verification (currently{' '}
            {totalSurvivingDayPhotos}). Submitting without 2 daylight photos will save your listing
            as a draft so you can add photos later from My Listings and submit for review.
          </div>
        )}
        {showNewListingPhotoWarning && !isNewListing && (
          <div className="field-error" style={{ marginTop: 10 }}>
            At least 2 daylight photos are required to submit for verification (currently{' '}
            {totalSurvivingDayPhotos}). Upload at least 2 daylight photos.
          </div>
        )}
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
          existingFiles={existingNightPhotos}
          onRemoveExisting={handleRemoveExisting}
          selectedCover={selectedCover}
          stagedDeleteIds={stagedDeleteIds}
          onUndoDelete={handleUndoDelete}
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
          existingFiles={existingSurroundingPhotos}
          onRemoveExisting={handleRemoveExisting}
          selectedCover={selectedCover}
          stagedDeleteIds={stagedDeleteIds}
          onUndoDelete={handleUndoDelete}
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
          existingFiles={existingVideo}
          onRemoveExisting={handleRemoveExisting}
          selectedCover={selectedCover}
          stagedDeleteIds={stagedDeleteIds}
          onUndoDelete={handleUndoDelete}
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
        isStagedForDelete={(item) => stagedDeleteIds.includes(item.id)}
        onSetCover={(item) =>
          handleSelectCover(
            item.type === 'EXISTING'
              ? { type: 'EXISTING', id: item.id }
              : { type: 'NEW', uploadId: item.id },
          )
        }
        onRemove={(item) => {
          if (item.type === 'EXISTING') {
            if (stagedDeleteIds.includes(item.id)) {
              handleUndoDelete(item.id);
            } else {
              handleRemoveExisting(item.id);
            }
          } else {
            const catField =
              item.category === 'DAY_PHOTO'
                ? 'f_dayPhotos'
                : item.category === 'NIGHT_PHOTO'
                  ? 'f_nightPhotos'
                  : item.category === 'SURROUNDING_PHOTO'
                    ? 'f_surroundingPhotos'
                    : 'f_video';
            handleRemoveNewFile(catField, item);
          }
        }}
      />

      <RegNav showBack={true}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {isNewListing && (
            <button
              type="button"
              className="btn-back"
              onClick={() => submit({ saveAsDraft: true })}
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Save as Draft'}
            </button>
          )}
          <button
            type="button"
            className="btn-next btn-submit"
            onClick={submit}
            disabled={isSubmitDisabled}
          >
            {submitting
              ? 'Submitting...'
              : isDraft && !submitForReview
                ? 'Save Draft Changes →'
                : isDraft
                  ? 'Save & Submit for Review →'
                  : 'Submit Billboard Listing →'}
          </button>
        </div>
      </RegNav>
    </div>
  );
}
