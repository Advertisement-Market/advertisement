import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import * as v from '@/lib/validators';
import { apiErrorMessage } from '@/lib/apiClient';
import { fetchPincode, isValidPincode, sanitizePincode } from '@/features/auth/pincodeLookup';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { BUSINESS_TYPES, INDUSTRIES } from '@/features/advertiser/advertiserConstants';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { AdvertiserMediaCard } from './AdvertiserMediaCard';
import { NOTIF_PREFS } from './data';

const FIELD_ORDER = [
  'firstName',
  'lastName',
  'phone',
  'contactDesignation',
  'contactEmail',
  'companyName',
  'businessType',
  'website',
  'industries',
  'gstNumber',
  'panNumber',
  'pincode',
  'addressLine1',
  'addressLine2',
  'landmark',
  'city',
  'state',
];

const EMPTY_FORM = {
  accountEmail: '',
  firstName: '',
  lastName: '',
  phone: '',
  contactDesignation: '',
  contactEmail: '',
  companyName: '',
  businessType: '',
  website: '',
  industries: [],
  gstNumber: '',
  panNumber: '',
  pincode: '',
  addressLine1: '',
  addressLine2: '',
  landmark: '',
  city: '',
  state: '',
};

function profileToForm(profile) {
  return {
    accountEmail: profile?.accountEmail || '',
    firstName: profile?.firstName || '',
    lastName: profile?.lastName || '',
    phone: profile?.phone || '',
    contactDesignation: profile?.contactDesignation || '',
    contactEmail: profile?.contactEmail || '',
    companyName: profile?.companyName || '',
    businessType: profile?.businessType || '',
    website: profile?.website || '',
    industries: Array.isArray(profile?.industries) ? [...profile.industries] : [],
    gstNumber: profile?.gstNumber || '',
    panNumber: profile?.panNumber || '',
    pincode: profile?.address?.pincode || '',
    addressLine1: profile?.address?.line1 || '',
    addressLine2: profile?.address?.line2 || '',
    landmark: profile?.address?.landmark || '',
    city: profile?.address?.city || '',
    state: profile?.address?.state || '',
  };
}

function normalizeForCompare(form) {
  return {
    firstName: form.firstName.trim(),
    lastName: form.lastName.trim(),
    phone: form.phone.trim(),
    contactDesignation: form.contactDesignation.trim(),
    contactEmail: form.contactEmail.trim().toLowerCase(),
    companyName: form.companyName.trim(),
    businessType: form.businessType.trim(),
    website: form.website.trim(),
    industries: [...new Set(form.industries.map((i) => i.trim()).filter(Boolean))].sort(),
    gstNumber: form.gstNumber.trim().toUpperCase(),
    panNumber: form.panNumber.trim().toUpperCase(),
    pincode: form.pincode.trim(),
    addressLine1: form.addressLine1.trim(),
    addressLine2: form.addressLine2.trim(),
    landmark: form.landmark.trim(),
    city: form.city.trim(),
    state: form.state.trim(),
  };
}

function isFormDirty(form, baseline) {
  if (!baseline) return false;
  const a = normalizeForCompare(form);
  const b = normalizeForCompare(baseline);
  return Object.keys(a).some((key) => {
    if (key === 'industries') {
      if (a.industries.length !== b.industries.length) return true;
      return a.industries.some((val, idx) => val !== b.industries[idx]);
    }
    return a[key] !== b[key];
  });
}

function validateForm(form) {
  const errs = {};
  const check = (field, ...validators) => {
    for (const fn of validators) {
      const msg = fn(form[field]);
      if (msg) {
        errs[field] = msg;
        return;
      }
    }
  };

  check('firstName', v.required());
  check('phone', v.required(), v.phone());
  check('contactDesignation', v.required());
  check('contactEmail', v.required(), v.email());
  check('companyName', v.required());
  check('businessType', v.required());
  check('website', v.url());
  if (!form.industries || form.industries.length === 0) {
    errs.industries = 'Select at least one industry.';
  }
  check('gstNumber', v.gst());
  check('panNumber', v.pan());
  check('pincode', v.required(), v.pincode());
  check('addressLine1', v.required());
  check('city', v.required());
  check('state', v.required());

  return errs;
}

function mapServerFieldErrors(fieldErrors = {}) {
  const mapped = {};
  for (const [rawKey, msg] of Object.entries(fieldErrors)) {
    const key = rawKey.startsWith('industries[') ? 'industries' : rawKey;
    if (!mapped[key]) {
      mapped[key] = msg;
    }
  }
  return mapped;
}

function isCanceledError(err) {
  return (
    err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError'
  );
}

export function AdvertiserSettings({ onDirtyChange }) {
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState(EMPTY_FORM);
  const [baseline, setBaseline] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});
  const [businessTypes, setBusinessTypes] = useState(BUSINESS_TYPES);
  const [industryOptions, setIndustryOptions] = useState(INDUSTRIES);

  const isMountedRef = useRef(true);
  const lastLoadedPincodeRef = useRef('');
  const pincodeAbortRef = useRef(null);
  const pincodeSeqRef = useRef(0);
  const fieldRefs = useRef({});
  const firstIndustryRef = useRef(null);

  const userId = user?.id;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      pincodeAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    advertiserApi
      .getProfile({ signal: controller.signal })
      .then((data) => {
        const initial = profileToForm(data);
        setForm(initial);
        setBaseline(initial);
        setErrors({});
        lastLoadedPincodeRef.current = initial.pincode;
        setLoading(false);
      })
      .catch((err) => {
        if (isCanceledError(err)) return;
        setLoadError(apiErrorMessage(err, 'Failed to load your profile.'));
        setLoading(false);
      });
    return () => controller.abort();
  }, [userId, reloadKey]);

  const handleRetry = () => {
    setLoading(true);
    setLoadError(null);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      advertiserApi.getBusinessTypes?.({ signal: controller.signal }) ?? Promise.resolve([]),
      advertiserApi.getIndustries?.({ signal: controller.signal }) ?? Promise.resolve([]),
    ]).then(([btRes, indRes]) => {
      if (btRes.status === 'fulfilled' && Array.isArray(btRes.value) && btRes.value.length > 0) {
        setBusinessTypes([
          { value: '', label: 'Select business type' },
          ...btRes.value.map((o) => o.label),
        ]);
      }
      if (indRes.status === 'fulfilled' && Array.isArray(indRes.value) && indRes.value.length > 0) {
        setIndustryOptions(indRes.value.map((o) => o.label));
      }
    });
    return () => controller.abort();
  }, []);

  const dirty = useMemo(() => isFormDirty(form, baseline), [form, baseline]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    return () => onDirtyChange?.(false);
  }, [onDirtyChange]);

  const focusFirstError = useCallback((errs) => {
    for (const field of FIELD_ORDER) {
      if (!errs[field]) continue;
      if (field === 'industries') {
        firstIndustryRef.current?.focus();
      } else {
        fieldRefs.current[field]?.focus();
      }
      return;
    }
  }, []);

  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handlePincodeChange = (rawValue) => {
    const sanitized = sanitizePincode(rawValue);
    setField('pincode', sanitized);

    if (
      sanitized.length === 6 &&
      isValidPincode(sanitized) &&
      sanitized !== lastLoadedPincodeRef.current
    ) {
      pincodeAbortRef.current?.abort();
      const controller = new AbortController();
      pincodeAbortRef.current = controller;
      const seq = ++pincodeSeqRef.current;

      fetchPincode(sanitized, { signal: controller.signal }).then((res) => {
        if (!isMountedRef.current || seq !== pincodeSeqRef.current) return;
        if (res.ok) {
          lastLoadedPincodeRef.current = sanitized;
          setForm((prev) => ({
            ...prev,
            city: res.city || prev.city,
            state: res.state || prev.state,
          }));
          setErrors((prev) => {
            if (!prev.city && !prev.state) return prev;
            const next = { ...prev };
            delete next.city;
            delete next.state;
            return next;
          });
        }
      });
    }
  };

  const toggleIndustry = (ind) => {
    setForm((prev) => {
      const exists = prev.industries.includes(ind);
      const nextIndustries = exists
        ? prev.industries.filter((i) => i !== ind)
        : [...prev.industries, ind];
      return { ...prev, industries: nextIndustries };
    });
    setErrors((prev) => {
      if (!prev.industries) return prev;
      const next = { ...prev };
      delete next.industries;
      return next;
    });
  };

  const allIndustries = useMemo(
    () => Array.from(new Set([...industryOptions, ...form.industries])),
    [industryOptions, form.industries],
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clientErrors = validateForm(form);
    if (Object.keys(clientErrors).length > 0) {
      setErrors(clientErrors);
      focusFirstError(clientErrors);
      return;
    }

    setSaving(true);
    setErrors({});

    const payload = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      phone: form.phone.trim(),
      companyName: form.companyName.trim(),
      businessType: form.businessType.trim(),
      website: form.website.trim(),
      gstNumber: form.gstNumber.trim().toUpperCase(),
      panNumber: form.panNumber.trim().toUpperCase(),
      contactDesignation: form.contactDesignation.trim(),
      contactEmail: form.contactEmail.trim().toLowerCase(),
      industries: form.industries,
      addressLine1: form.addressLine1.trim(),
      addressLine2: form.addressLine2.trim(),
      landmark: form.landmark.trim(),
      city: form.city.trim(),
      state: form.state.trim(),
      pincode: form.pincode.trim(),
    };

    try {
      const updated = await advertiserApi.updateProfile(payload);
      if (isMountedRef.current) {
        const nextForm = profileToForm(updated);
        setForm(nextForm);
        setBaseline(nextForm);
        setErrors({});
        lastLoadedPincodeRef.current = nextForm.pincode;
        setSaving(false);
      }
      updateUser({
        firstName: updated.firstName,
        lastName: updated.lastName,
        phone: updated.phone,
      });
      showToast('Profile saved successfully!', 'success');
    } catch (err) {
      if (isMountedRef.current) {
        setSaving(false);
        const status = err?.response?.status;
        const data = err?.response?.data;

        if (status === 409 && data?.errorCode === 'GST_ALREADY_EXISTS') {
          const msg = apiErrorMessage(err);
          const nextErrs = { gstNumber: msg };
          setErrors(nextErrs);
          focusFirstError(nextErrs);
          showToast(msg, 'error');
          return;
        }

        if (status === 400 && data?.fieldErrors) {
          const mapped = mapServerFieldErrors(data.fieldErrors);
          setErrors(mapped);
          focusFirstError(mapped);
          showToast(apiErrorMessage(err), 'error');
          return;
        }

        showToast(apiErrorMessage(err, 'Failed to save your profile.'), 'error');
      }
    }
  };

  if (loading) {
    return (
      <div className="page active">
        <div className="page-header">
          <div>
            <h2>Profile &amp; Settings</h2>
            <p>Manage your account, business identity and office address.</p>
          </div>
        </div>
        <div
          className="section-card"
          style={{ padding: 28 }}
          aria-busy="true"
          aria-label="Loading profile"
        >
          <div
            className="adv-skeleton-line"
            style={{ width: '40%', height: 22, marginBottom: 18 }}
          />
          <div
            className="adv-skeleton-line"
            style={{ width: '100%', height: 40, marginBottom: 14 }}
          />
          <div
            className="adv-skeleton-line"
            style={{ width: '100%', height: 40, marginBottom: 14 }}
          />
          <div className="adv-skeleton-line" style={{ width: '75%', height: 40 }} />
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="page active">
        <div className="page-header">
          <div>
            <h2>Profile &amp; Settings</h2>
            <p>Manage your account, business identity and office address.</p>
          </div>
        </div>
        <div className="section-card adv-settings-error" role="alert" style={{ padding: 28 }}>
          <h3 style={{ marginBottom: 8 }}>Could not load your profile</h3>
          <p style={{ color: 'var(--ink-faint)', marginBottom: 16 }}>{loadError}</p>
          <button type="button" className="btn-primary" onClick={handleRetry}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const renderFieldError = (field) =>
    errors[field] ? (
      <div id={`adv-${field}-err`} className="adv-field-error" role="alert">
        {errors[field]}
      </div>
    ) : null;

  const describedBy = (field, helperId) => {
    const ids = [];
    if (helperId) ids.push(helperId);
    if (errors[field]) ids.push(`adv-${field}-err`);
    return ids.length ? ids.join(' ') : undefined;
  };

  return (
    <div className="page active">
      <div className="page-header">
        <div>
          <h2>Profile &amp; Settings</h2>
          <p>Manage your account, business identity and office address.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="adv-settings-grid">
        <div className="section-card" style={{ padding: 28 }}>
          <h3 className="adv-card-title">Account &amp; Contact</h3>

          <div className="form-group">
            <label htmlFor="adv-accountEmail">Account Email</label>
            <input
              id="adv-accountEmail"
              type="email"
              className="form-control"
              value={form.accountEmail}
              disabled
              aria-describedby="adv-accountEmail-help"
            />
            <div id="adv-accountEmail-help" className="adv-field-help">
              Login email cannot be changed here.
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adv-firstName">First Name</label>
              <input
                id="adv-firstName"
                ref={(el) => {
                  fieldRefs.current.firstName = el;
                }}
                type="text"
                className={cn('form-control', errors.firstName && 'is-invalid')}
                value={form.firstName}
                onChange={(e) => setField('firstName', e.target.value)}
                aria-invalid={Boolean(errors.firstName)}
                aria-describedby={describedBy('firstName')}
              />
              {renderFieldError('firstName')}
            </div>

            <div className="form-group">
              <label htmlFor="adv-lastName">Last Name</label>
              <input
                id="adv-lastName"
                ref={(el) => {
                  fieldRefs.current.lastName = el;
                }}
                type="text"
                className={cn('form-control', errors.lastName && 'is-invalid')}
                value={form.lastName}
                onChange={(e) => setField('lastName', e.target.value)}
                aria-invalid={Boolean(errors.lastName)}
                aria-describedby={describedBy('lastName')}
              />
              {renderFieldError('lastName')}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="adv-phone">Phone Number</label>
            <input
              id="adv-phone"
              ref={(el) => {
                fieldRefs.current.phone = el;
              }}
              type="tel"
              className={cn('form-control', errors.phone && 'is-invalid')}
              value={form.phone}
              onChange={(e) => setField('phone', e.target.value)}
              aria-invalid={Boolean(errors.phone)}
              aria-describedby={describedBy('phone')}
            />
            {renderFieldError('phone')}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adv-contactDesignation">Contact Designation</label>
              <input
                id="adv-contactDesignation"
                ref={(el) => {
                  fieldRefs.current.contactDesignation = el;
                }}
                type="text"
                className={cn('form-control', errors.contactDesignation && 'is-invalid')}
                value={form.contactDesignation}
                onChange={(e) => setField('contactDesignation', e.target.value)}
                aria-invalid={Boolean(errors.contactDesignation)}
                aria-describedby={describedBy('contactDesignation')}
              />
              {renderFieldError('contactDesignation')}
            </div>

            <div className="form-group">
              <label htmlFor="adv-contactEmail">Contact Email</label>
              <input
                id="adv-contactEmail"
                ref={(el) => {
                  fieldRefs.current.contactEmail = el;
                }}
                type="email"
                className={cn('form-control', errors.contactEmail && 'is-invalid')}
                value={form.contactEmail}
                onChange={(e) => setField('contactEmail', e.target.value)}
                aria-invalid={Boolean(errors.contactEmail)}
                aria-describedby={describedBy('contactEmail')}
              />
              {renderFieldError('contactEmail')}
            </div>
          </div>
        </div>

        <div className="section-card" style={{ padding: 28 }}>
          <h3 className="adv-card-title">Business Identity</h3>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adv-companyName">Company Name</label>
              <input
                id="adv-companyName"
                ref={(el) => {
                  fieldRefs.current.companyName = el;
                }}
                type="text"
                className={cn('form-control', errors.companyName && 'is-invalid')}
                value={form.companyName}
                onChange={(e) => setField('companyName', e.target.value)}
                aria-invalid={Boolean(errors.companyName)}
                aria-describedby={describedBy('companyName')}
              />
              {renderFieldError('companyName')}
            </div>

            <div className="form-group">
              <label htmlFor="adv-businessType">Business Type</label>
              <select
                id="adv-businessType"
                ref={(el) => {
                  fieldRefs.current.businessType = el;
                }}
                className={cn('form-control', errors.businessType && 'is-invalid')}
                value={form.businessType}
                onChange={(e) => setField('businessType', e.target.value)}
                aria-invalid={Boolean(errors.businessType)}
                aria-describedby={describedBy('businessType')}
              >
                {businessTypes.map((opt) => {
                  const val = typeof opt === 'string' ? opt : opt.value;
                  const label = typeof opt === 'string' ? opt : opt.label;
                  return (
                    <option key={val || 'empty'} value={val}>
                      {label}
                    </option>
                  );
                })}
              </select>
              {renderFieldError('businessType')}
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="adv-website">Website</label>
            <input
              id="adv-website"
              ref={(el) => {
                fieldRefs.current.website = el;
              }}
              type="url"
              className={cn('form-control', errors.website && 'is-invalid')}
              value={form.website}
              onChange={(e) => setField('website', e.target.value)}
              placeholder="https://example.com"
              aria-invalid={Boolean(errors.website)}
              aria-describedby={describedBy('website')}
            />
            {renderFieldError('website')}
          </div>

          <div className="form-group">
            <span className="adv-group-label" id="adv-industries-label">
              Industries
            </span>
            <div
              className="adv-industry-chips"
              role="group"
              aria-labelledby="adv-industries-label"
              aria-describedby={errors.industries ? 'adv-industries-err' : undefined}
            >
              {allIndustries.map((ind, idx) => {
                const checked = form.industries.includes(ind);
                const chipId = `adv-industry-${idx}`;
                return (
                  <label
                    key={ind}
                    htmlFor={chipId}
                    className={cn('adv-chip', checked && 'selected')}
                  >
                    <input
                      id={chipId}
                      ref={idx === 0 ? firstIndustryRef : undefined}
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleIndustry(ind)}
                      aria-invalid={Boolean(errors.industries)}
                    />
                    <span>{ind}</span>
                  </label>
                );
              })}
            </div>
            {renderFieldError('industries')}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adv-gstNumber">GST Number</label>
              <input
                id="adv-gstNumber"
                ref={(el) => {
                  fieldRefs.current.gstNumber = el;
                }}
                type="text"
                className={cn('form-control', errors.gstNumber && 'is-invalid')}
                value={form.gstNumber}
                onChange={(e) => setField('gstNumber', e.target.value.toUpperCase())}
                maxLength={15}
                aria-invalid={Boolean(errors.gstNumber)}
                aria-describedby={describedBy('gstNumber')}
              />
              {renderFieldError('gstNumber')}
            </div>

            <div className="form-group">
              <label htmlFor="adv-panNumber">PAN Number</label>
              <input
                id="adv-panNumber"
                ref={(el) => {
                  fieldRefs.current.panNumber = el;
                }}
                type="text"
                className={cn('form-control', errors.panNumber && 'is-invalid')}
                value={form.panNumber}
                onChange={(e) => setField('panNumber', e.target.value.toUpperCase())}
                maxLength={10}
                aria-invalid={Boolean(errors.panNumber)}
                aria-describedby={describedBy('panNumber')}
              />
              {renderFieldError('panNumber')}
            </div>
          </div>
        </div>

        <div className="section-card" style={{ padding: 28 }}>
          <h3 className="adv-card-title">Office Address</h3>

          <div className="form-group">
            <label htmlFor="adv-pincode">PIN Code</label>
            <input
              id="adv-pincode"
              ref={(el) => {
                fieldRefs.current.pincode = el;
              }}
              type="text"
              inputMode="numeric"
              maxLength={6}
              className={cn('form-control', errors.pincode && 'is-invalid')}
              value={form.pincode}
              onChange={(e) => handlePincodeChange(e.target.value)}
              aria-invalid={Boolean(errors.pincode)}
              aria-describedby={describedBy('pincode')}
            />
            {renderFieldError('pincode')}
          </div>

          <div className="form-group">
            <label htmlFor="adv-addressLine1">Address Line 1</label>
            <input
              id="adv-addressLine1"
              ref={(el) => {
                fieldRefs.current.addressLine1 = el;
              }}
              type="text"
              className={cn('form-control', errors.addressLine1 && 'is-invalid')}
              value={form.addressLine1}
              onChange={(e) => setField('addressLine1', e.target.value)}
              aria-invalid={Boolean(errors.addressLine1)}
              aria-describedby={describedBy('addressLine1')}
            />
            {renderFieldError('addressLine1')}
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adv-addressLine2">Address Line 2</label>
              <input
                id="adv-addressLine2"
                ref={(el) => {
                  fieldRefs.current.addressLine2 = el;
                }}
                type="text"
                className={cn('form-control', errors.addressLine2 && 'is-invalid')}
                value={form.addressLine2}
                onChange={(e) => setField('addressLine2', e.target.value)}
                aria-invalid={Boolean(errors.addressLine2)}
                aria-describedby={describedBy('addressLine2')}
              />
              {renderFieldError('addressLine2')}
            </div>

            <div className="form-group">
              <label htmlFor="adv-landmark">Landmark</label>
              <input
                id="adv-landmark"
                ref={(el) => {
                  fieldRefs.current.landmark = el;
                }}
                type="text"
                className={cn('form-control', errors.landmark && 'is-invalid')}
                value={form.landmark}
                onChange={(e) => setField('landmark', e.target.value)}
                aria-invalid={Boolean(errors.landmark)}
                aria-describedby={describedBy('landmark')}
              />
              {renderFieldError('landmark')}
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="adv-city">City</label>
              <input
                id="adv-city"
                ref={(el) => {
                  fieldRefs.current.city = el;
                }}
                type="text"
                className={cn('form-control', errors.city && 'is-invalid')}
                value={form.city}
                onChange={(e) => setField('city', e.target.value)}
                aria-invalid={Boolean(errors.city)}
                aria-describedby={describedBy('city', 'adv-city-help')}
              />
              <div id="adv-city-help" className="adv-field-help">
                Auto-filled from PIN, you can edit.
              </div>
              {renderFieldError('city')}
            </div>

            <div className="form-group">
              <label htmlFor="adv-state">State</label>
              <input
                id="adv-state"
                ref={(el) => {
                  fieldRefs.current.state = el;
                }}
                type="text"
                className={cn('form-control', errors.state && 'is-invalid')}
                value={form.state}
                onChange={(e) => setField('state', e.target.value)}
                aria-invalid={Boolean(errors.state)}
                aria-describedby={describedBy('state', 'adv-state-help')}
              />
              <div id="adv-state-help" className="adv-field-help">
                Auto-filled from PIN, you can edit.
              </div>
              {renderFieldError('state')}
            </div>
          </div>

          <div className="adv-save-row">
            <button type="submit" className="btn-primary" disabled={!dirty || saving}>
              {saving ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </div>

        <AdvertiserMediaCard />

        <div className="section-card" style={{ padding: 28 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 20,
            }}
          >
            <h3 className="adv-card-title" style={{ marginBottom: 0 }}>
              Notification Preferences
            </h3>
            <span className="adv-badge-soon">Coming soon</span>
          </div>
          <div aria-disabled="true" style={{ opacity: 0.6 }}>
            {NOTIF_PREFS.map(([label, sub]) => (
              <div
                key={label}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '12px 0',
                  borderBottom: '1px solid var(--border)',
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 400, color: 'var(--ink-rich)' }}>
                    {label}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-faint)', fontWeight: 300 }}>
                    {sub}
                  </div>
                </div>
                <button type="button" className="toggle-switch on" disabled aria-label={label} />
              </div>
            ))}
          </div>
        </div>
      </form>
    </div>
  );
}
