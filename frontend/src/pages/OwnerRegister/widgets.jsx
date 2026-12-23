/* eslint-disable react-refresh/only-export-components */
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import * as v from '@/lib/validators';
import { useRegister, useFieldError, FieldError, FieldLabel } from '@/features/register';
import { maxDurationForUnit } from '@/features/auth/pricingPackageDefaults';
import { MAX_VIDEO_BYTES, MAX_VIDEO_LABEL, VIDEO_ACCEPT_TYPES } from '@/lib/config';

/* ── 6-box OTP ── */
export function OtpBoxes({ channel, dest, disabled }) {
  const { field, setField, showToast } = useRegister();
  const verifiedFieldName = channel === 'email' ? 'f_emailVerified' : 'f_phoneVerified';
  const isVerified = Boolean(field(verifiedFieldName));
  const [internalStage, setInternalStage] = useState('idle'); // idle | sent
  const stage = isVerified ? 'verified' : internalStage;
  const [countdown, setCountdown] = useState(0);
  const [digits, setDigits] = useState(['', '', '', '', '', '']);
  const refs = useRef([]);
  const timer = useRef(null);
  useEffect(() => () => clearInterval(timer.current), []);

  const send = () => {
    if (countdown > 0) return;
    setInternalStage('sent');
    showToast(`OTP sent to ${dest?.() || 'you'}. (Demo: use 123456)`, 'success');
    setCountdown(30);
    clearInterval(timer.current);
    timer.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          clearInterval(timer.current);
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const onDigit = (i, v) => {
    const d = v.replace(/\D/g, '').slice(-1);
    setDigits((arr) => {
      const next = [...arr];
      next[i] = d;
      return next;
    });
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const onKey = (i, e) => {
    if (e.key === 'Backspace' && !digits[i] && i > 0) refs.current[i - 1]?.focus();
  };

  const verify = () => {
    if (digits.join('') === '123456') {
      setField(verifiedFieldName, true);
      setInternalStage('idle');
      clearInterval(timer.current);
      setCountdown(0);
      setDigits(['', '', '', '', '', '']);
      showToast(
        `${channel === 'email' ? 'Email' : 'Mobile number'} verified successfully.`,
        'success',
      );
    } else {
      showToast('Incorrect OTP. Please try again. (Hint: 123456)', 'error');
    }
  };

  if (stage === 'verified') {
    return (
      <div
        style={{
          marginTop: 8,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          color: 'var(--green)',
          fontSize: 12.5,
          fontWeight: 600,
        }}
      >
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
          <polyline points="20 6 9 17 4 12" />
        </svg>
        {channel === 'email' ? 'Email' : 'Mobile'} verified
      </div>
    );
  }

  return (
    <>
      {stage === 'idle' && (
        <div className="otp-row" style={{ display: 'block' }}>
          <button type="button" className="otp-send-btn" onClick={send} disabled={disabled}>
            Send OTP to verify {channel === 'email' ? 'email' : 'mobile'}
          </button>
        </div>
      )}
      {stage === 'sent' && (
        <div className="otp-input-group" style={{ display: 'flex' }}>
          {digits.map((d, i) => (
            <input
              key={i}
              ref={(el) => (refs.current[i] = el)}
              type="text"
              className="otp-box"
              maxLength={1}
              inputMode="numeric"
              value={d}
              onChange={(e) => onDigit(i, e.target.value)}
              onKeyDown={(e) => onKey(i, e)}
            />
          ))}
          <button type="button" className="otp-verify-btn" onClick={verify}>
            Verify
          </button>
          <button type="button" className="otp-resend" onClick={send} disabled={countdown > 0}>
            {countdown > 0 ? `Resend in ${countdown}s` : 'Resend'}
          </button>
        </div>
      )}
    </>
  );
}

/* ── Password with pw-rules-grid ── */
const EyeShow = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const EyeHide = (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

function PwWrap({ name, placeholder, invalidClass, onBlur, maxLength }) {
  const { field, setField } = useRegister();
  const [visible, setVisible] = useState(false);
  return (
    <div className="pw-wrap">
      <input
        type={visible ? 'text' : 'password'}
        className={cn('form-control', invalidClass)}
        placeholder={placeholder}
        maxLength={maxLength}
        value={field(name)}
        onChange={(e) => setField(name, e.target.value)}
        onBlur={onBlur}
      />
      <button
        type="button"
        className="pw-eye"
        onClick={() => setVisible((v) => !v)}
        tabIndex={-1}
        aria-label="Show password"
      >
        {visible ? EyeHide : EyeShow}
      </button>
    </div>
  );
}

export function PasswordRulesField({ name, placeholder }) {
  const { field } = useRegister();
  const val = field(name);
  const err = useFieldError(name, [
    v.required('Please set a password for your account.'),
    v.minLength(8, 'Password must be at least 8 characters.'),
    v.maxLength(72, 'Password must be at most 72 characters.'),
    (pw) =>
      !pw || /[A-Z]/.test(pw) ? null : 'Password must contain at least one uppercase letter.',
    (pw) => (!pw || /[0-9]/.test(pw) ? null : 'Password must contain at least one number.'),
    (pw) =>
      !pw || /[^A-Za-z0-9]/.test(pw) ? null : 'Password must contain at least one special symbol.',
  ]);
  const rules = [
    { key: 'length', text: '8+ characters', ok: val.length >= 8 },
    { key: 'upper', text: 'Uppercase letter', ok: /[A-Z]/.test(val) },
    { key: 'number', text: 'Number', ok: /[0-9]/.test(val) },
    { key: 'symbol', text: 'Special symbol', ok: /[^A-Za-z0-9]/.test(val) },
  ];
  return (
    <div className="form-group">
      <label>
        Password <span className="req">*</span>
      </label>
      <PwWrap
        name={name}
        placeholder={placeholder}
        maxLength={72}
        invalidClass={err.invalidClass}
        onBlur={err.onBlur}
      />
      {err.show && <FieldError show={err.show} error={err.error} />}
      <div className="pw-rules-grid">
        {rules.map((r) => (
          <div key={r.key} className={cn('pw-rule', r.ok && 'met')}>
            <span className="pw-rule-icon" />
            <span className="pw-rule-text">{r.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ConfirmPwField({ name, placeholder, against = 'f_password' }) {
  const { field } = useRegister();
  const value = field(name);
  const other = field(against);
  const err = useFieldError(name, [
    v.required('Please re-enter your password to confirm.'),
    (val) => (!val || val === other ? null : 'Passwords do not match.'),
  ]);
  const matches = value && value === other;
  return (
    <div className="form-group">
      <label>
        Confirm Password <span className="req">*</span>
      </label>
      <PwWrap
        name={name}
        placeholder={placeholder}
        maxLength={72}
        invalidClass={!matches ? err.invalidClass : ''}
        onBlur={err.onBlur}
      />
      {matches ? (
        <div className="form-hint success">Passwords match.</div>
      ) : (
        <FieldError show={err.show} error={err.error} />
      )}
    </div>
  );
}

/* ── Structure type grid (single select) ── */
export function TypeGrid({ name, options, required = false }) {
  const { field, setField } = useRegister();
  const value = field(name);
  const err = useFieldError(name, required ? [v.required('Please select a billboard type.')] : []);
  return (
    <>
      <div className={cn('type-grid', err.invalidClass)}>
        {options.map((opt) => (
          <div
            key={opt.code}
            className={cn('type-option', value === opt.code && 'selected')}
            onClick={() => {
              setField(name, opt.code);
              err.onBlur();
            }}
          >
            <div className="type-option-icon">{opt.icon}</div>
            <div className="type-option-label">{opt.label}</div>
          </div>
        ))}
      </div>
      <FieldError show={err.show} error={err.error} />
    </>
  );
}

function OtherTextField({ name, requiredMessage }) {
  const { field, setField } = useRegister();
  const err = useFieldError(name, [
    v.required(requiredMessage || 'Please specify a value.'),
    v.maxLength(120, 'Description must be at most 120 characters.'),
  ]);
  return (
    <>
      <input
        type="text"
        className={cn('form-control', err.invalidClass)}
        placeholder="Describe"
        maxLength={120}
        style={{ marginTop: 8 }}
        value={field(name)}
        onChange={(e) => setField(name, e.target.value)}
        onBlur={err.onBlur}
      />
      <FieldError show={err.show} error={err.error} />
    </>
  );
}

/* ── Select with an "Other" text reveal ── */
export function SelectWithOther({
  id,
  name,
  otherName,
  options,
  placeholder = 'Select',
  required = false,
  requiredMessage,
  otherRequiredMessage,
  onChange: customOnChange,
}) {
  const { field, setField } = useRegister();
  const value = field(name);
  const err = useFieldError(name, required ? [v.required(requiredMessage)] : []);
  return (
    <>
      <select
        id={id}
        className={cn('form-control', err.invalidClass)}
        value={value}
        onChange={(e) => {
          setField(name, e.target.value);
          customOnChange?.(e);
        }}
        onBlur={err.onBlur}
      >
        <option value="">{placeholder}</option>
        {options.map((o) =>
          typeof o === 'string' ? (
            <option key={o}>{o}</option>
          ) : (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ),
        )}
      </select>
      <FieldError show={err.show} error={err.error} />
      {v.isOther(value) && (
        <OtherTextField name={otherName} requiredMessage={otherRequiredMessage} />
      )}
    </>
  );
}

/* ── Ownership options (single select) ── */
export function OwnershipOptions({ name, options }) {
  const { field, setField } = useRegister();
  const value = field(name) || options[0].value;
  return (
    <div className="ownership-options" style={{ marginBottom: 20 }}>
      {options.map((o) => (
        <div
          key={o.value}
          className={cn('ownership-option', value === o.value && 'selected')}
          onClick={() => setField(name, o.value)}
        >
          <div className="ownership-icon">{o.icon}</div>
          <div>
            <div className="ownership-label">{o.label}</div>
            <div className="ownership-desc">{o.desc}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ApprovalOptions({ name, options }) {
  const { field, setField } = useRegister();
  const value = field(name) || options[0].value;
  return (
    <div className="approval-options">
      {options.map((o) => (
        <div
          key={o.value}
          className={cn('approval-option', value === o.value && 'selected')}
          onClick={() => setField(name, o.value)}
        >
          <div className="approval-radio" />
          <div className="approval-text">{o.text}</div>
        </div>
      ))}
    </div>
  );
}

export function generateUUID() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function normalizeUploadItem(item) {
  if (!item) return null;
  if (item instanceof File) {
    return { id: generateUUID(), file: item };
  }
  if (item.file instanceof File) {
    return item.id ? item : { id: generateUUID(), file: item.file };
  }
  return item;
}

/**
 * Extracts a display filename from any supported upload item shape
 * (raw File, { id, file }, { file, name }, or server-persisted metadata).
 */
export function getUploadItemFilename(item) {
  const normalized = normalizeUploadItem(item);
  if (!normalized) return '';
  return normalized.file?.name || normalized.originalName || normalized.name || '';
}

export function ThumbnailCard({
  item,
  isExisting = false,
  isCover = false,
  isProjectedCover = false,
  isStagedDelete = false,
  category,
  onSelectCover,
  onRemove,
  onUndoDelete,
  onPreview,
}) {
  const [previewUrl, setPreviewUrl] = useState(null);

  const isVideo =
    category === 'VIDEO' ||
    item?.category === 'VIDEO' ||
    item?.file?.type?.startsWith('video/') ||
    /\.(mp4|mov)$/i.test(item?.originalName || item?.file?.name || '');

  const isDayPhoto = category === 'DAY_PHOTO' || item?.category === 'DAY_PHOTO';
  const name = item?.originalName || item?.file?.name || 'Media Asset';
  const isPdf =
    /\.pdf$/i.test(item?.originalName || item?.file?.name || '') ||
    item?.file?.type === 'application/pdf' ||
    item?.contentType === 'application/pdf';

  useEffect(() => {
    if (isExisting) return;
    const file = item?.file || (item instanceof File ? item : null);
    if (!file || isVideo || isPdf) return;
    if (typeof URL?.createObjectURL !== 'function') return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPreviewUrl(url);
    return () => {
      URL?.revokeObjectURL?.(url);
    };
  }, [isExisting, item, isVideo, isPdf]);

  const displayUrl = isExisting
    ? item?.url || item?.fileUrl || (item?.storageKey ? `/api/media/${item.storageKey}` : null)
    : previewUrl;

  return (
    <div
      className={cn('thumbnail-card-wrapper', isStagedDelete && 'staged-delete')}
      style={{
        position: 'relative',
        width: 88,
        height: 88,
        borderRadius: 10,
        overflow: 'hidden',
        border: isCover
          ? '2px solid var(--teal, #0d9488)'
          : isProjectedCover
            ? '2px dashed var(--teal, #0d9488)'
            : isStagedDelete
              ? '1px dashed #ef4444'
              : '1px solid var(--border-medium, #cbd5e1)',
        background: isStagedDelete ? 'rgba(254, 242, 242, 0.7)' : 'var(--cream-warm, #f8fafc)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: 10,
        color: 'var(--ink-faint, #64748b)',
        boxShadow: isCover ? '0 0 0 2px rgba(13, 148, 136, 0.2)' : '0 1px 3px rgba(0,0,0,0.06)',
        cursor: 'pointer',
      }}
      onClick={() => onPreview && onPreview(item)}
      title="Click to preview full-size"
    >
      {/* Visual content: image or video placeholder */}
      {isVideo ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 6,
            textAlign: 'center',
            gap: 4,
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--teal, #0d9488)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="2" y="2" width="20" height="20" rx="2.18" ry="2.18" />
            <line x1="7" y1="2" x2="7" y2="22" />
            <line x1="17" y1="2" x2="17" y2="22" />
            <line x1="2" y1="12" x2="22" y2="12" />
            <line x1="2" y1="7" x2="7" y2="7" />
            <line x1="2" y1="17" x2="7" y2="17" />
            <line x1="17" y1="17" x2="22" y2="17" />
            <line x1="17" y1="7" x2="22" y2="7" />
          </svg>
          <span
            style={{
              fontSize: 8.5,
              fontWeight: 600,
              maxWidth: 76,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {name}
          </span>
        </div>
      ) : isPdf ? (
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 6,
            textAlign: 'center',
            gap: 4,
          }}
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--teal, #0d9488)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <span
            style={{
              fontSize: 8.5,
              fontWeight: 600,
              maxWidth: 76,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {name}
          </span>
        </div>
      ) : displayUrl ? (
        <img
          src={displayUrl}
          alt={name}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            opacity: isStagedDelete ? 0.35 : 1,
            filter: isStagedDelete ? 'grayscale(80%)' : 'none',
          }}
        />
      ) : (
        <span style={{ padding: 4, textAlign: 'center', wordBreak: 'break-all' }}>{name}</span>
      )}

      {/* Cover Badges for Day Photos */}
      {isDayPhoto && isCover && !isStagedDelete && (
        <div
          style={{
            position: 'absolute',
            bottom: 3,
            left: 3,
            background: 'var(--teal, #0d9488)',
            color: '#fff',
            fontSize: 8,
            fontWeight: 700,
            padding: '1.5px 5px',
            borderRadius: 4,
            letterSpacing: 0.3,
            boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
          }}
        >
          ⭐ COVER
        </div>
      )}

      {isDayPhoto && isProjectedCover && !isCover && !isStagedDelete && (
        <div
          style={{
            position: 'absolute',
            bottom: 3,
            left: 3,
            background: 'rgba(71, 85, 105, 0.85)',
            color: '#fff',
            fontSize: 7.5,
            fontWeight: 600,
            padding: '1.5px 4px',
            borderRadius: 3,
          }}
          title="Will automatically become cover if no cover is selected"
        >
          AUTO COVER
        </div>
      )}

      {/* Set as Cover action for Day Photos */}
      {isDayPhoto && !isCover && !isStagedDelete && onSelectCover && (
        <button
          type="button"
          className="btn-set-cover-card"
          title="Set as Primary Cover"
          aria-label="Set as cover photo"
          onClick={(e) => {
            e.stopPropagation();
            onSelectCover(item);
          }}
          style={{
            position: 'absolute',
            bottom: 3,
            right: 3,
            background: 'rgba(15, 23, 42, 0.75)',
            color: '#fff',
            fontSize: 8,
            padding: '2px 5px',
            borderRadius: 4,
            border: 'none',
            cursor: 'pointer',
          }}
        >
          Make Cover
        </button>
      )}

      {/* Staged Delete Overlay */}
      {isStagedDelete && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(239, 68, 68, 0.15)',
            padding: 4,
            textAlign: 'center',
          }}
        >
          <span
            style={{
              fontSize: 8,
              fontWeight: 700,
              color: '#b91c1c',
              marginBottom: 4,
            }}
          >
            Removing
          </span>
          {onUndoDelete && (
            <button
              type="button"
              aria-label="Undo removal"
              onClick={(e) => {
                e.stopPropagation();
                onUndoDelete(item.id);
              }}
              style={{
                fontSize: 8.5,
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: 4,
                background: '#fff',
                color: 'var(--teal, #0d9488)',
                border: '1px solid var(--teal, #0d9488)',
                cursor: 'pointer',
              }}
            >
              ↩ Undo
            </button>
          )}
        </div>
      )}

      {/* Remove button */}
      {!isStagedDelete && onRemove && (
        <button
          type="button"
          title="Remove this photo"
          aria-label="Remove photo"
          onClick={(e) => {
            e.stopPropagation();
            onRemove(item);
          }}
          style={{
            position: 'absolute',
            top: 3,
            right: 3,
            width: 20,
            height: 20,
            borderRadius: '50%',
            background: 'rgba(239, 68, 68, 0.9)',
            color: '#fff',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 11,
            fontWeight: 700,
            cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(0,0,0,0.2)',
          }}
        >
          ✕
        </button>
      )}
    </div>
  );
}

/* ── Photo / file upload zone with thumbnail previews & delete handling ── */
export function UploadZone({
  icon,
  title = 'Drag & drop or click to browse',
  sub,
  instruction,
  formatHint,
  accept,
  multiple = true,
  sectionTitle,
  badge,
  single,
  style,
  files: controlledFiles,
  onChange,
  existingFiles = [],
  onRemoveExisting,
  category,
  maxCount = 10,
  selectedCover,
  onSelectCover,
  projectedCoverId,
  stagedDeleteIds = [],
  onUndoDelete,
  onPreviewItem,
}) {
  const { showToast } = useRegister();
  const inputRef = useRef(null);
  const [internalFiles, setInternalFiles] = useState([]);
  const [dragging, setDragging] = useState(false);

  const isControlled = Array.isArray(controlledFiles) && typeof onChange === 'function';

  // Normalize files so each entry is guaranteed { id, file }
  const currentFiles = useMemo(() => {
    const raw = isControlled ? controlledFiles : internalFiles;
    return (raw || []).map(normalizeUploadItem).filter(Boolean);
  }, [isControlled, controlledFiles, internalFiles]);

  const setFiles = (updater) => {
    if (isControlled) {
      const next = typeof updater === 'function' ? updater(currentFiles) : updater;
      onChange(next);
    } else {
      setInternalFiles(updater);
    }
  };

  const validateFile = (file) => {
    if (!file || file.size === 0) {
      showToast(`File "${file?.name || 'selected'}" is empty and cannot be uploaded.`, 'error');
      return false;
    }
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    // Legal document validation (PDF or image, up to 20MB). Checked before the video branch
    // so a video dropped into a document dropzone is rejected on the client, instead of
    // passing the generic video sniff and failing later during batch media sync.
    const isDocument =
      category === 'OWNERSHIP_DOC' ||
      category === 'APPROVAL_DOC' ||
      category === 'PRODUCT_BROCHURE' ||
      category === 'BRAND_GUIDELINES' ||
      category === 'DESIGN_FILES' ||
      category === 'ADDITIONAL_DOCS';
    if (isDocument) {
      const isPdf = ext === 'pdf' || file.type === 'application/pdf';
      const isImage =
        ['jpg', 'jpeg', 'png'].includes(ext) || ['image/jpeg', 'image/png'].includes(file.type);
      if (!isPdf && !isImage) {
        showToast(
          `Invalid document "${file.name}". Only PDF, JPG, and PNG are supported.`,
          'error',
        );
        return false;
      }
      if (file.size > 20 * 1024 * 1024) {
        showToast(`Document "${file.name}" exceeds the 20MB limit.`, 'error');
        return false;
      }
      return true;
    }

    // Fall back to extension if browser reports empty file.type for .mov recordings
    const isVideo =
      category === 'VIDEO' || file.type.startsWith('video/') || ['mp4', 'mov'].includes(ext);

    if (isVideo) {
      if (!['mp4', 'mov'].includes(ext) && !['video/mp4', 'video/quicktime'].includes(file.type)) {
        showToast(
          `Invalid video format for "${file.name}". Only MP4 and MOV are supported.`,
          'error',
        );
        return false;
      }
      if (file.size > MAX_VIDEO_BYTES) {
        showToast(`Video "${file.name}" exceeds the 50MB limit.`, 'error');
        return false;
      }
      return true;
    }

    // Photo validation
    if (['heic', 'webp', 'svg', 'gif', 'bmp'].includes(ext)) {
      showToast(
        `Format .${ext} is not supported. Please upload standard JPG or PNG images.`,
        'error',
      );
      return false;
    }
    if (!['jpg', 'jpeg', 'png'].includes(ext) && !['image/jpeg', 'image/png'].includes(file.type)) {
      showToast(`Invalid image file "${file.name}". Only JPG and PNG are supported.`, 'error');
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast(`Photo "${file.name}" exceeds the 10MB limit.`, 'error');
      return false;
    }
    return true;
  };

  const add = (list) => {
    const arr = Array.from(list);
    if (!arr.length) return;

    const valid = arr.filter(validateFile);
    if (!valid.length) return;

    const currentTotal = existingFiles.length + currentFiles.length;
    if (currentTotal >= maxCount) {
      showToast(`Limit reached: maximum ${maxCount} files allowed.`, 'error');
      return;
    }

    const availableSlots = maxCount - currentTotal;
    const toAdd = (single ? valid.slice(0, 1) : valid.slice(0, availableSlots)).map((f) => ({
      id: generateUUID(),
      file: f,
    }));

    if (toAdd.length < valid.length) {
      showToast(
        `Only ${toAdd.length} file(s) added to stay within the limit of ${maxCount}.`,
        'warning',
      );
    } else {
      showToast(`${toAdd.length} ${toAdd.length === 1 ? 'file' : 'files'} added.`, 'success');
    }

    setFiles((prev) => (single ? toAdd : [...prev, ...toAdd]));
  };

  const removeFile = (itemToRemove) => {
    setFiles((prev) => prev.filter((it) => it.id !== itemToRemove.id));
  };

  return (
    <div className="upload-section" style={style}>
      {sectionTitle && (
        <div className="upload-section-title">
          {sectionTitle} {badge}
        </div>
      )}
      <div
        className={cn('upload-zone', dragging && 'dragover')}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          add(e.dataTransfer.files);
        }}
      >
        <div className="upload-icon">{icon}</div>
        <div className="upload-title">{title}</div>
        {instruction && <div className="upload-instruction">{instruction}</div>}
        {(formatHint || sub || category === 'VIDEO') && (
          <div className="upload-sub">
            {formatHint || sub || (category === 'VIDEO' ? MAX_VIDEO_LABEL : undefined)}
          </div>
        )}
      </div>
      <input
        type="file"
        accept={accept || (category === 'VIDEO' ? VIDEO_ACCEPT_TYPES : undefined)}
        multiple={multiple}
        ref={inputRef}
        style={{ display: 'none' }}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Previews: Existing files + Newly added files */}
      {(existingFiles.length > 0 || currentFiles.length > 0) && (
        <div
          className="upload-preview"
          style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 14 }}
        >
          {/* 1. Existing Media from DB */}
          {existingFiles.map((item) => {
            const isStagedDelete = stagedDeleteIds.some((id) => String(id) === String(item.id));
            const isCover =
              (selectedCover?.type === 'EXISTING' &&
                String(selectedCover.id) === String(item.id)) ||
              (!selectedCover && item.isCover && !isStagedDelete);
            const isProjectedCover =
              !selectedCover && String(projectedCoverId) === String(item.id) && !isStagedDelete;

            return (
              <ThumbnailCard
                key={`existing-${item.id}`}
                item={item}
                isExisting={true}
                isCover={isCover}
                isProjectedCover={isProjectedCover}
                isStagedDelete={isStagedDelete}
                category={category}
                onSelectCover={() =>
                  onSelectCover && onSelectCover({ type: 'EXISTING', id: item.id })
                }
                onRemove={() => onRemoveExisting && onRemoveExisting(item.id)}
                onUndoDelete={onUndoDelete}
                onPreview={() => onPreviewItem && onPreviewItem(item)}
              />
            );
          })}

          {/* 2. Newly Added Files */}
          {currentFiles.map((item) => {
            const isCover = selectedCover?.type === 'NEW' && selectedCover.uploadId === item.id;
            const isProjectedCover = !selectedCover && projectedCoverId === item.id;

            return (
              <ThumbnailCard
                key={`new-${item.id}`}
                item={item}
                isExisting={false}
                isCover={isCover}
                isProjectedCover={isProjectedCover}
                isStagedDelete={false}
                category={category}
                onSelectCover={() =>
                  onSelectCover && onSelectCover({ type: 'NEW', uploadId: item.id })
                }
                onRemove={() => removeFile(item)}
                onPreview={() => onPreviewItem && onPreviewItem(item)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export const BOOKING_DURATION_UNITS = [
  { value: 'DAYS', label: 'Days' },
  { value: 'WEEKS', label: 'Weeks' },
  { value: 'MONTHS', label: 'Months' },
  { value: 'YEARS', label: 'Years' },
];

export function MinBookingInput() {
  const { field, setField, revealErrors } = useRegister();
  const value = field('f_minBookingValue') ?? '';
  const unit = field('f_minBookingUnit') || 'MONTHS';
  const maxVal = maxDurationForUnit(unit);
  const [badInput, setBadInput] = useState(false);
  const [touched, setTouched] = useState(false);
  const {
    error: baseError,
    show: baseShow,
    invalidClass: baseInvalid,
    onBlur,
  } = useFieldError('f_minBookingValue', [
    v.required('Please enter a minimum booking duration.'),
    v.integer('Must be a whole number.'),
    v.range(1, maxVal, `Must be between 1 and ${maxVal}.`),
  ]);
  const showBadInput = badInput && (touched || revealErrors);
  const show = showBadInput || baseShow;
  const error = showBadInput ? 'Enter a valid whole number.' : baseError;
  const invalidClass = show ? 'invalid' : baseInvalid;

  return (
    <div className="form-group">
      <FieldLabel label="Minimum Booking Duration" required />
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="number"
          min="1"
          max={maxVal}
          step="1"
          className={cn('form-control', invalidClass)}
          style={{ flex: 1, minWidth: 0 }}
          placeholder="1"
          value={value}
          onChange={(e) => {
            setBadInput(Boolean(e.target.validity?.badInput));
            setField('f_minBookingValue', e.target.value);
          }}
          onBlur={(e) => {
            setBadInput(Boolean(e.target.validity?.badInput));
            setTouched(true);
            onBlur(e);
          }}
        />
        <select
          className="form-control"
          style={{ flex: 1.2, minWidth: 0 }}
          value={unit}
          onChange={(e) => setField('f_minBookingUnit', e.target.value)}
        >
          {BOOKING_DURATION_UNITS.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
      </div>
      {show ? (
        <FieldError show={show} error={error} />
      ) : (
        <div className="form-hint">E.g., 15 Days, 2 Weeks, or 1 Month</div>
      )}
    </div>
  );
}
