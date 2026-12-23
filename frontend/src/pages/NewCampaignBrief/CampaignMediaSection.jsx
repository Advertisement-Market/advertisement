import { useEffect, useState } from 'react';
import { advertiserApi } from '@/features/advertiser/advertiserApi';
import { MAX_DOCUMENT_BYTES, MAX_IMAGE_BYTES, MAX_VIDEO_BYTES } from '@/lib/config';
import { apiErrorMessage } from '@/lib/apiClient';
import { useRegister } from '@/features/register';
import { UploadZone } from '../OwnerRegister/widgets';
import { ImageLightboxModal } from '@/components/ui/ImageLightboxModal/ImageLightboxModal';

const icon = (paths) => (
  <svg
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {paths}
  </svg>
);

const ImageIcon = icon(
  <>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <polyline points="21 15 16 10 5 21" />
  </>,
);

const DocIcon = icon(
  <>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </>,
);

const PaletteIcon = icon(
  <>
    <circle cx="13.5" cy="6.5" r=".5" />
    <circle cx="17.5" cy="10.5" r=".5" />
    <circle cx="8.5" cy="7.5" r=".5" />
    <circle cx="6.5" cy="12.5" r=".5" />
    <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
  </>,
);

const VideoIcon = icon(
  <>
    <polygon points="23 7 16 12 23 17 23 7" />
    <rect x="1" y="5" width="15" height="14" rx="2" />
  </>,
);

const LayersIcon = icon(
  <>
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
  </>,
);

const ClipIcon = icon(
  <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />,
);

const CAMPAIGN_MEDIA_SLOTS = [
  {
    category: 'IMAGES',
    sectionTitle: 'Images',
    instruction: 'Product or brand photos for agencies',
    formatHint: 'JPG, PNG · Max 10MB each',
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    maxBytes: MAX_IMAGE_BYTES,
    maxLabel: '10MB',
    maxCount: 10,
    isPrivate: false,
    icon: ImageIcon,
  },
  {
    category: 'PRODUCT_BROCHURE',
    sectionTitle: 'Product Brochure',
    instruction: 'Product catalog or campaign brief deck',
    formatHint: 'PDF, JPG, PNG · Max 20MB · Private',
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    maxBytes: MAX_DOCUMENT_BYTES,
    maxLabel: '20MB',
    maxCount: 5,
    isPrivate: true,
    icon: DocIcon,
  },
  {
    category: 'BRAND_GUIDELINES',
    sectionTitle: 'Brand Guidelines',
    instruction: 'Logo usage, colors, and typography rules',
    formatHint: 'PDF, JPG, PNG · Max 20MB · Private',
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    maxBytes: MAX_DOCUMENT_BYTES,
    maxLabel: '20MB',
    maxCount: 5,
    isPrivate: true,
    icon: PaletteIcon,
  },
  {
    category: 'VIDEO',
    sectionTitle: 'Video Files',
    instruction: 'Ad creatives, reels, or reference footage',
    formatHint: 'MP4 · Max 50MB',
    accept: '.mp4,video/mp4',
    maxBytes: MAX_VIDEO_BYTES,
    maxLabel: '50MB',
    maxCount: 3,
    isPrivate: false,
    icon: VideoIcon,
  },
  {
    category: 'DESIGN_FILES',
    sectionTitle: 'Design Files',
    instruction: 'Exported layouts or print-ready proofs',
    formatHint: 'PDF, JPG, PNG · Max 20MB · Private',
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    maxBytes: MAX_DOCUMENT_BYTES,
    maxLabel: '20MB',
    maxCount: 5,
    isPrivate: true,
    icon: LayersIcon,
  },
  {
    category: 'ADDITIONAL_DOCS',
    sectionTitle: 'Additional Documents',
    instruction: 'Any other reference materials for agencies',
    formatHint: 'PDF, JPG, PNG · Max 20MB · Private',
    accept: '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png',
    maxBytes: MAX_DOCUMENT_BYTES,
    maxLabel: '20MB',
    maxCount: 5,
    isPrivate: true,
    icon: ClipIcon,
  },
];

const isAbortError = (err) =>
  err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED';

const makeQueueId = (category) =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${category}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const unwrapFile = (item) => (item instanceof File ? item : item?.file || null);

export function CampaignMediaSection({ campaignId }) {
  const { field, setField, showToast } = useRegister();
  const isEdit = Boolean(campaignId);
  const [serverItems, setServerItems] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  const rawQueue = field('f_campaignMediaQueue');
  const queuedItems = Array.isArray(rawQueue) ? rawQueue : [];

  const isPdfEntry = (entry) => {
    const file = entry?.file;
    const type = entry?.contentType || file?.type || '';
    const name = entry?.originalName || file?.name || '';
    return type === 'application/pdf' || /\.pdf$/i.test(name);
  };

  const lightboxItems = [
    ...serverItems
      .filter((m) => !isPdfEntry(m) && !m.isPrivate)
      .map((m) => ({
        id: m.id,
        url: m.url,
        name: m.originalName,
        originalName: m.originalName,
        contentType: m.contentType,
        fileSizeBytes: m.fileSizeBytes,
        category: m.category,
        isExisting: true,
      })),
    ...(isEdit
      ? []
      : queuedItems
          .filter((q) => !isPdfEntry(q))
          .map((q) => ({
            id: q.uploadId,
            uploadId: q.uploadId,
            file: q.file,
            name: q.file?.name,
            originalName: q.file?.name,
            contentType: q.file?.type,
            category: q.category,
            isExisting: false,
          }))),
  ];

  const handlePreviewItem = async (item) => {
    if (!item) return;
    if ((isPdfEntry(item) || item.isPrivate) && item.url) {
      try {
        await advertiserApi.openPrivateMedia(item.url);
      } catch (err) {
        showToast(apiErrorMessage(err, 'Could not open document preview.'), 'error');
      }
      return;
    }
    if (isPdfEntry(item) && item.file && typeof URL !== 'undefined' && URL.createObjectURL) {
      const blobUrl = URL.createObjectURL(item.file);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      return;
    }

    const idx = lightboxItems.findIndex(
      (candidate) =>
        (item.id && candidate.id === item.id) ||
        (item.uploadId && candidate.uploadId === item.uploadId) ||
        (item.file && candidate.file === item.file),
    );
    if (idx >= 0) {
      setLightboxIndex(idx);
      setLightboxOpen(true);
    }
  };

  useEffect(() => {
    if (!isEdit) return undefined;
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      try {
        const res = await advertiserApi.getCampaignMedia(campaignId, { signal: controller.signal });
        if (!controller.signal.aborted) {
          setServerItems(Array.isArray(res) ? res : []);
        }
      } catch (err) {
        if (!isAbortError(err) && !controller.signal.aborted) {
          showToast(apiErrorMessage(err, 'Could not load campaign attachments.'), 'error');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [campaignId, isEdit, showToast]);

  const handleZoneChange = async (slot, nextItems) => {
    const incoming = Array.isArray(nextItems) ? nextItems : [];

    // Filter out oversized files before queueing/uploading
    const validItems = [];
    for (const entry of incoming) {
      const file = unwrapFile(entry);
      if (file && file.size > slot.maxBytes) {
        showToast(`${file.name} exceeds maximum allowed size of ${slot.maxLabel}.`, 'error');
      } else if (file) {
        validItems.push(entry);
      }
    }

    if (!isEdit) {
      const others = queuedItems.filter((q) => q.category !== slot.category);
      const updatedForSlot = validItems.map((entry) => {
        const file = unwrapFile(entry);
        const existing = queuedItems.find((q) => q.category === slot.category && q.file === file);
        return (
          existing || {
            uploadId: entry?.uploadId || makeQueueId(slot.category),
            category: slot.category,
            title: slot.sectionTitle,
            file,
          }
        );
      });
      setField('f_campaignMediaQueue', [...others, ...updatedForSlot]);
      return;
    }

    // In edit mode, upload newly dropped files immediately to the backend pipeline
    const newFiles = validItems.map(unwrapFile).filter(Boolean);
    if (newFiles.length === 0) return;

    try {
      const uploaded = [];
      for (const file of newFiles) {
        const res = await advertiserApi.uploadCampaignMedia(
          campaignId,
          slot.category,
          file,
          makeQueueId(slot.category),
        );
        uploaded.push(res);
      }
      setServerItems((prev) => [...prev, ...uploaded]);
      showToast(`${uploaded.length} file(s) uploaded.`, 'success');
    } catch (err) {
      showToast(apiErrorMessage(err, 'Upload failed. Please try again.'), 'error');
    }
  };

  const handleRemoveExisting = async (mediaId) => {
    try {
      await advertiserApi.deleteCampaignMedia(campaignId, mediaId);
      setServerItems((prev) => prev.filter((item) => item.id !== mediaId));
      showToast('Attachment removed.', 'success');
    } catch (err) {
      showToast(apiErrorMessage(err, 'Could not remove attachment.'), 'error');
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {loading && (
        <div role="status" className="field-hint">
          Loading existing attachments…
        </div>
      )}
      {CAMPAIGN_MEDIA_SLOTS.map((slot) => {
        const existingForSlot = serverItems
          .filter((m) => m.category === slot.category)
          .map((m) => ({
            id: m.id,
            url: m.url,
            originalName: m.originalName,
            contentType: m.contentType,
            fileSizeBytes: m.fileSizeBytes,
            category: m.category,
            isPrivate: Boolean(m.isPrivate),
          }));

        const queuedForSlot = isEdit
          ? []
          : queuedItems
              .filter((q) => q.category === slot.category)
              .map((q) => ({ uploadId: q.uploadId, file: q.file, category: q.category }));

        return (
          <UploadZone
            key={slot.category}
            sectionTitle={slot.sectionTitle}
            badge={
              <span className="badge-optional">
                {slot.isPrivate ? 'Optional · Private' : 'Optional'}
              </span>
            }
            icon={slot.icon}
            title="Drag & drop or click to browse"
            instruction={slot.instruction}
            formatHint={slot.formatHint}
            accept={slot.accept}
            category={slot.category}
            maxCount={slot.maxCount}
            files={queuedForSlot}
            onChange={(next) => handleZoneChange(slot, next)}
            existingFiles={existingForSlot}
            onRemoveExisting={handleRemoveExisting}
            onPreviewItem={handlePreviewItem}
          />
        );
      })}

      <ImageLightboxModal
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        items={lightboxItems}
        initialIndex={lightboxIndex}
      />
    </div>
  );
}
