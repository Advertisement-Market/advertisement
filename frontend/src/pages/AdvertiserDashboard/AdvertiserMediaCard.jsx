import { useEffect, useRef, useState } from 'react';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { MAX_DOCUMENT_BYTES, MAX_IMAGE_BYTES } from '@/lib/config';
import { apiErrorMessage } from '@/lib/apiClient';
import { useToast } from '@/context/ToastContext';

const formatFileSize = (bytes) => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

const PRIVATE_DOC_SLOTS = [
  {
    category: 'COMPANY_PROFILE',
    title: 'Company Profile / Brochure',
    ariaLabel: 'Upload company profile',
    successMessage: 'Company profile uploaded.',
    removedMessage: 'Company profile removed.',
  },
  {
    category: 'REG_CERTIFICATE',
    title: 'Company Registration Certificate',
    ariaLabel: 'Upload company registration certificate',
    successMessage: 'Company registration certificate uploaded.',
    removedMessage: 'Company registration certificate removed.',
  },
  {
    category: 'MSME_CERTIFICATE',
    title: 'MSME Certificate',
    ariaLabel: 'Upload MSME certificate',
    successMessage: 'MSME certificate uploaded.',
    removedMessage: 'MSME certificate removed.',
  },
];

const DOC_SLOT_MAP = Object.fromEntries(PRIVATE_DOC_SLOTS.map((s) => [s.category, s]));

export function AdvertiserMediaCard() {
  const { showToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyCategory, setBusyCategory] = useState('');
  const logoInputRef = useRef(null);
  const docInputRefs = useRef({});

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await advertiserApi.getMedia({ signal: controller.signal });
        if (!controller.signal.aborted) {
          setItems(Array.isArray(res) ? res : []);
        }
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return;
        setError(apiErrorMessage(err, 'Could not load uploaded brand files.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, []);

  const logo = items.find((m) => m.category === 'LOGO') || null;

  const handleUpload = async (category, file, inputEl) => {
    if (!file) return;
    const maxBytes = category === 'LOGO' ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;
    const maxLabel = category === 'LOGO' ? '10MB' : '20MB';
    if (file.size > maxBytes) {
      showToast(`File exceeds maximum allowed size of ${maxLabel}.`, 'error');
      if (inputEl) inputEl.value = '';
      return;
    }
    setBusyCategory(category);
    try {
      const uploaded = await advertiserApi.uploadMedia(category, file);
      setItems((prev) => [...prev.filter((m) => m.category !== category), uploaded]);
      showToast(
        category === 'LOGO'
          ? 'Brand logo uploaded.'
          : DOC_SLOT_MAP[category]?.successMessage || 'Document uploaded.',
        'success',
      );
    } catch (err) {
      showToast(apiErrorMessage(err, 'Upload failed. Please try again.'), 'error');
    } finally {
      setBusyCategory('');
      if (inputEl) inputEl.value = '';
    }
  };

  const handleDelete = async (media) => {
    if (!media) return;
    setBusyCategory(media.category);
    try {
      await advertiserApi.deleteMedia(media.id);
      setItems((prev) => prev.filter((m) => m.id !== media.id));
      showToast(
        media.category === 'LOGO'
          ? 'Brand logo removed.'
          : DOC_SLOT_MAP[media.category]?.removedMessage || 'Document removed.',
        'success',
      );
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not remove file.'), 'error');
    } finally {
      setBusyCategory('');
    }
  };

  return (
    <div className="section-card" style={{ padding: 28 }}>
      <h3 className="adv-card-title" style={{ marginBottom: 6 }}>
        Brand Logo &amp; Verification Documents
      </h3>
      <p style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginBottom: 20 }}>
        Upload your brand logo (public) and private verification/company documents.
      </p>

      {loading && (
        <div role="status" style={{ fontSize: 13, color: 'var(--ink-faint)' }}>
          Loading files…
        </div>
      )}

      {!loading && error && (
        <div role="alert" style={{ color: '#991b1b', fontSize: 13, marginBottom: 12 }}>
          {error}
        </div>
      )}

      {!loading && (
        <div style={{ display: 'grid', gap: 16 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              flexWrap: 'wrap',
              padding: 14,
              border: '1px solid var(--border)',
              borderRadius: 10,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {logo ? (
                <img
                  src={logo.url}
                  alt="Brand logo"
                  style={{
                    width: 48,
                    height: 48,
                    objectFit: 'contain',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                    background: '#fff',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 8,
                    border: '1px dashed var(--border)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    color: 'var(--ink-faint)',
                  }}
                >
                  Logo
                </div>
              )}
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 500 }}>Brand Logo</div>
                <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>
                  {logo
                    ? `${logo.originalName} · ${formatFileSize(logo.fileSizeBytes)}`
                    : 'PNG, JPG · Max 10MB'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg"
                aria-label="Upload brand logo"
                style={{ display: 'none' }}
                onChange={(e) => handleUpload('LOGO', e.target.files?.[0], logoInputRef.current)}
              />
              <button
                type="button"
                className="btn-secondary"
                disabled={busyCategory === 'LOGO'}
                onClick={() => logoInputRef.current?.click()}
              >
                {busyCategory === 'LOGO' ? 'Uploading…' : logo ? 'Replace Logo' : 'Upload Logo'}
              </button>
              {logo && (
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ color: '#b91c1c' }}
                  disabled={busyCategory === 'LOGO'}
                  onClick={() => handleDelete(logo)}
                >
                  Remove
                </button>
              )}
            </div>
          </div>

          {PRIVATE_DOC_SLOTS.map((slot) => {
            const doc = items.find((m) => m.category === slot.category) || null;
            const isBusy = busyCategory === slot.category;
            return (
              <div
                key={slot.category}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 16,
                  flexWrap: 'wrap',
                  padding: 14,
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>{slot.title}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>
                    {doc
                      ? `${doc.originalName} · ${formatFileSize(doc.fileSizeBytes)} · Private`
                      : 'PDF, JPG, PNG · Max 20MB · Stored privately'}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    ref={(el) => {
                      docInputRefs.current[slot.category] = el;
                    }}
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    aria-label={slot.ariaLabel}
                    style={{ display: 'none' }}
                    onChange={(e) =>
                      handleUpload(
                        slot.category,
                        e.target.files?.[0],
                        docInputRefs.current[slot.category],
                      )
                    }
                  />
                  {doc && (
                    <button
                      type="button"
                      className="btn-ghost"
                      onClick={async () => {
                        try {
                          await advertiserApi.openPrivateMedia(doc.url);
                        } catch (err) {
                          showToast(apiErrorMessage(err, 'Could not open document.'), 'error');
                        }
                      }}
                    >
                      View
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isBusy}
                    onClick={() => docInputRefs.current[slot.category]?.click()}
                  >
                    {isBusy ? 'Uploading…' : doc ? 'Replace Document' : 'Upload Document'}
                  </button>
                  {doc && (
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ color: '#b91c1c' }}
                      disabled={isBusy}
                      onClick={() => handleDelete(doc)}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
