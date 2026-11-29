import React, { useEffect, useId, useRef, useState } from 'react';
import { Button, Modal, Spin, Tooltip, message } from 'antd';
import {
  CloudUploadOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ExportOutlined,
  EyeOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  FileWordOutlined,
  PaperClipOutlined,
  PlusOutlined,
  ZoomInOutlined,
} from '@ant-design/icons';
import './VoucherAttachmentsDropper.css';

export interface VoucherAttachmentItem {
  id: string;
  attachmentId?: number;
  mediaId?: string;
  file?: File;
  name: string;
  size?: number;
  mimeType: string;
  previewUrl?: string;
  downloadUrl?: string;
  isLocal?: boolean;
}

interface VoucherAttachmentsDropperProps {
  value: VoucherAttachmentItem[];
  onChange: (items: VoucherAttachmentItem[]) => void;
  onRemoveSaved?: (attachmentId: number) => void;
  maxFiles?: number;
  maxFileSizeMB?: number;
  disabled?: boolean;
  loading?: boolean;
  title?: string;
}

const ACCEPTED_MIME_PREFIXES = ['image/'];
const ACCEPTED_EXTENSIONS = new Set([
  'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt',
]);
const ACCEPT_ATTR = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';

const getExtension = (fileName: string): string => {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) return '';
  return clean.slice(lastDot + 1).toLowerCase();
};

const splitFileName = (fileName: string): { stem: string; extWithDot: string } => {
  const clean = fileName.trim();
  const lastDot = clean.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === clean.length - 1) {
    return { stem: clean, extWithDot: '' };
  }
  return {
    stem: clean.slice(0, lastDot),
    extWithDot: clean.slice(lastDot),
  };
};

const isImageItem = (item: Pick<VoucherAttachmentItem, 'name' | 'mimeType'>): boolean => {
  if (item.mimeType?.startsWith('image/')) return true;
  const ext = getExtension(item.name);
  return ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes(ext);
};

const isPdfItem = (item: Pick<VoucherAttachmentItem, 'name' | 'mimeType'>): boolean => {
  if (item.mimeType === 'application/pdf') return true;
  return getExtension(item.name) === 'pdf';
};

const getFileKind = (item: Pick<VoucherAttachmentItem, 'name' | 'mimeType'>) => {
  if (isImageItem(item)) return 'image';
  if (isPdfItem(item)) return 'pdf';
  const ext = getExtension(item.name);
  if (['doc', 'docx'].includes(ext)) return 'word';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return 'excel';
  return 'other';
};

const formatFileSize = (bytes?: number): string => {
  if (bytes === undefined || bytes === null || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const isSupportedFile = (file: File): boolean => {
  if (ACCEPTED_MIME_PREFIXES.some((prefix) => file.type.startsWith(prefix))) {
    return true;
  }
  const ext = getExtension(file.name);
  return ACCEPTED_EXTENSIONS.has(ext);
};

export const VoucherAttachmentsDropper: React.FC<VoucherAttachmentsDropperProps> = ({
  value,
  onChange,
  onRemoveSaved,
  maxFiles = 2,
  maxFileSizeMB = 10,
  disabled = false,
  loading = false,
  title = 'Attachments',
}) => {
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const createdUrlsRef = useRef<Set<string>>(new Set());

  const [isDragOver, setIsDragOver] = useState(false);
  const [previewItem, setPreviewItem] = useState<VoucherAttachmentItem | null>(null);
  const [renderedPdfUrl, setRenderedPdfUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const isFull = value.length >= maxFiles;
  const isInteractiveDisabled = disabled || loading;

  // Revoke any local object URLs we created when the component unmounts
  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  // Load remote PDFs into a local blob URL for reliable in-modal embedding
  useEffect(() => {
    let activeBlobUrl: string | null = null;
    let cancelled = false;

    if (!previewItem?.previewUrl || !isPdfItem(previewItem)) {
      setRenderedPdfUrl(null);
      setPdfLoading(false);
      setPdfError(null);
      return;
    }

    if (previewItem.previewUrl.startsWith('blob:')) {
      setRenderedPdfUrl(previewItem.previewUrl);
      setPdfLoading(false);
      setPdfError(null);
      return;
    }

    setPdfLoading(true);
    setPdfError(null);

    fetch(previewItem.previewUrl)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        const pdfBlob = new Blob([blob], { type: 'application/pdf' });
        activeBlobUrl = URL.createObjectURL(pdfBlob);
        setRenderedPdfUrl(activeBlobUrl);
      })
      .catch(() => {
        if (cancelled) return;
        setPdfError('Remote storage prevented inline embedding. Use "Open in Tab" or "Download" below.');
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });

    return () => {
      cancelled = true;
      if (activeBlobUrl) URL.revokeObjectURL(activeBlobUrl);
    };
  }, [previewItem]);

  const addFiles = (incoming: FileList | File[]) => {
    if (isInteractiveDisabled) return;
    const files = Array.from(incoming);
    if (files.length === 0) return;

    const remaining = maxFiles - value.length;
    if (remaining <= 0) {
      message.warning(`Maximum ${maxFiles} attachments allowed per voucher. Remove one to add another.`);
      return;
    }

    const accepted: VoucherAttachmentItem[] = [];
    let skippedLimit = 0;

    for (const file of files) {
      if (accepted.length >= remaining) {
        skippedLimit += 1;
        continue;
      }
      if (!isSupportedFile(file)) {
        message.warning(`"${file.name}" is not a supported image or document type.`);
        continue;
      }
      if (file.size > maxFileSizeMB * 1024 * 1024) {
        message.warning(`"${file.name}" exceeds the ${maxFileSizeMB} MB limit.`);
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      createdUrlsRef.current.add(previewUrl);

      accepted.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        name: file.name,
        size: file.size,
        mimeType: file.type || '',
        previewUrl,
        downloadUrl: previewUrl,
        isLocal: true,
      });
    }

    if (skippedLimit > 0) {
      message.warning(`Maximum ${maxFiles} attachments allowed per voucher.`);
    }

    if (accepted.length > 0) {
      onChange([...value, ...accepted]);
    }
  };

  const handleRemove = (item: VoucherAttachmentItem) => {
    if (isInteractiveDisabled) return;
    if (item.isLocal && item.previewUrl && createdUrlsRef.current.has(item.previewUrl)) {
      URL.revokeObjectURL(item.previewUrl);
      createdUrlsRef.current.delete(item.previewUrl);
    }
    if (!item.isLocal && item.attachmentId !== undefined) {
      onRemoveSaved?.(item.attachmentId);
    }
    if (previewItem?.id === item.id) {
      setPreviewItem(null);
    }
    onChange(value.filter((entry) => entry.id !== item.id));
  };

  const handleOpenPicker = () => {
    if (isInteractiveDisabled || isFull) return;
    fileInputRef.current?.click();
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    if (isInteractiveDisabled) return;
    const files = e.clipboardData?.files;
    if (files && files.length > 0) {
      e.preventDefault();
      addFiles(files);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isInteractiveDisabled) return;
    dragDepthRef.current += 1;
    setIsDragOver(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isInteractiveDisabled) return;
    e.dataTransfer.dropEffect = isFull ? 'none' : 'copy';
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragOver(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragOver(false);
    if (isInteractiveDisabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };

  const handleDownload = (item: VoucherAttachmentItem) => {
    const url = item.downloadUrl || item.previewUrl;
    if (!url) {
      message.warning('File URL is not available.');
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.download = item.name;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderFileTile = (item: VoucherAttachmentItem) => {
    const kind = getFileKind(item);
    if (kind === 'image' && item.previewUrl) {
      return (
        <>
          <img src={item.previewUrl} alt={item.name} className="vad-thumb-img" />
          <span className="vad-thumb-overlay" aria-hidden="true">
            <ZoomInOutlined />
          </span>
        </>
      );
    }
    if (kind === 'pdf') {
      return (
        <span className="vad-file-tile is-pdf" aria-hidden="true">
          <FilePdfOutlined />
        </span>
      );
    }
    if (kind === 'word') {
      return (
        <span className="vad-file-tile is-word" aria-hidden="true">
          <FileWordOutlined />
        </span>
      );
    }
    if (kind === 'excel') {
      return (
        <span className="vad-file-tile is-excel" aria-hidden="true">
          <FileExcelOutlined />
        </span>
      );
    }
    return (
      <span className="vad-file-tile is-other" aria-hidden="true">
        <FileTextOutlined />
      </span>
    );
  };

  const counterClass =
    value.length === 0 ? 'vad-counter' : isFull ? 'vad-counter is-full' : 'vad-counter is-partial';

  const rootClass = [
    'vad-root',
    isDragOver && !isFull ? 'is-drag-over' : '',
    isDragOver && isFull ? 'is-drag-full' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      className={rootClass}
      aria-label={title}
      onPaste={handlePaste}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_ATTR}
        multiple={maxFiles - value.length > 1}
        hidden
        disabled={isInteractiveDisabled || isFull}
        onChange={handleInputChange}
      />

      {/* Header */}
      <div className="vad-header">
        <div className="vad-header-left">
          <span className="vad-header-icon" aria-hidden="true">
            <PaperClipOutlined />
          </span>
          <span className="vad-title">{title}</span>
          <span className="vad-optional">(Optional • Max {maxFiles})</span>
          {loading && <Spin size="small" />}
        </div>

        <div className="vad-header-right">
          <span className="vad-formats-hint">
            Drag, paste, or browse • Up to {maxFileSizeMB} MB
          </span>
          <span className={counterClass} aria-live="polite">
            <span className="vad-counter-dot" aria-hidden="true" />
            {value.length} / {maxFiles}
          </span>
        </div>
      </div>

      {/* Body: Empty full-width dropzone OR 2-slot grid */}
      {value.length === 0 ? (
        <button
          type="button"
          className="vad-dropzone"
          disabled={isInteractiveDisabled}
          onClick={handleOpenPicker}
        >
          <span className="vad-dropzone-left">
            <span className="vad-dropzone-icon" aria-hidden="true">
              <CloudUploadOutlined />
            </span>
            <span className="vad-dropzone-copy">
              <span className="vad-dropzone-primary">
                {isDragOver
                  ? 'Release to attach file'
                  : 'Drop receipt, invoice, or slip here'}
              </span>
              <span className="vad-dropzone-secondary">
                Attach up to {maxFiles} images or documents per voucher
              </span>
              <span className="vad-format-chips" aria-hidden="true">
                <span className="vad-format-chip">JPG</span>
                <span className="vad-format-chip">PNG</span>
                <span className="vad-format-chip">PDF</span>
                <span className="vad-format-chip">DOC</span>
                <span className="vad-format-chip">XLS</span>
              </span>
            </span>
          </span>

          <span className="vad-browse-pill" aria-hidden="true">
            <PlusOutlined />
            Browse files
          </span>
        </button>
      ) : (
        <div className="vad-slots-grid">
          {value.map((item) => {
            const { stem, extWithDot } = splitFileName(item.name);
            const extLabel = (getExtension(item.name) || 'FILE').toUpperCase();
            const sizeLabel = formatFileSize(item.size);

            return (
              <div key={item.id} className="vad-card">
                <button
                  type="button"
                  className="vad-thumb-btn"
                  onClick={() => setPreviewItem(item)}
                  aria-label={`Preview ${item.name}`}
                >
                  {renderFileTile(item)}
                </button>

                <div className="vad-card-body">
                  <span className="vad-filename" title={item.name}>
                    <span className="vad-filename-stem">{stem}</span>
                    {extWithDot}
                  </span>

                  <div className="vad-meta-row">
                    <span className="vad-type-pill">{extLabel}</span>
                    {sizeLabel && <span>{sizeLabel}</span>}
                    <span
                      className={`vad-status-pill ${item.isLocal ? 'is-pending' : 'is-saved'}`}
                    >
                      <span className="vad-status-dot" aria-hidden="true" />
                      {item.isLocal ? 'Pending save' : 'Saved'}
                    </span>
                  </div>
                </div>

                <div className="vad-card-actions">
                  <Tooltip title="Preview">
                    <button
                      type="button"
                      className="vad-icon-btn"
                      onClick={() => setPreviewItem(item)}
                      aria-label={`Preview ${item.name}`}
                    >
                      <EyeOutlined />
                    </button>
                  </Tooltip>
                  {(item.downloadUrl || item.previewUrl) && (
                    <Tooltip title="Download">
                      <button
                        type="button"
                        className="vad-icon-btn"
                        onClick={() => handleDownload(item)}
                        aria-label={`Download ${item.name}`}
                      >
                        <DownloadOutlined />
                      </button>
                    </Tooltip>
                  )}
                  <Tooltip title="Remove">
                    <button
                      type="button"
                      className="vad-icon-btn is-danger"
                      disabled={isInteractiveDisabled}
                      onClick={() => handleRemove(item)}
                      aria-label={`Remove ${item.name}`}
                    >
                      <DeleteOutlined />
                    </button>
                  </Tooltip>
                </div>
              </div>
            );
          })}

          {!isFull && (
            <button
              type="button"
              className="vad-slot-dropper"
              disabled={isInteractiveDisabled}
              onClick={handleOpenPicker}
            >
              <span className="vad-slot-plus" aria-hidden="true">
                <PlusOutlined />
              </span>
              <span className="vad-dropzone-copy">
                <span className="vad-dropzone-primary">
                  {isDragOver
                    ? 'Release to attach 2nd file'
                    : `Add file ${value.length + 1} of ${maxFiles}`}
                </span>
                <span className="vad-dropzone-secondary">
                  Drop here, paste, or click to browse
                </span>
              </span>
            </button>
          )}
        </div>
      )}

      {/* Preview Modal */}
      <Modal
        open={!!previewItem}
        onCancel={() => setPreviewItem(null)}
        title={previewItem?.name || 'Attachment Preview'}
        width={previewItem && isPdfItem(previewItem) ? 840 : 660}
        footer={
          previewItem ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 12, color: '#64748b' }}>
                {formatFileSize(previewItem.size) || (previewItem.isLocal ? 'Pending save' : 'Saved attachment')}
              </span>
              <div style={{ display: 'flex', gap: 8 }}>
                {previewItem.previewUrl && !previewItem.previewUrl.startsWith('blob:') && (
                  <Button
                    icon={<ExportOutlined />}
                    onClick={() => window.open(previewItem.previewUrl, '_blank', 'noopener,noreferrer')}
                  >
                    Open in Tab
                  </Button>
                )}
                {(previewItem.downloadUrl || previewItem.previewUrl) && (
                  <Button icon={<DownloadOutlined />} onClick={() => handleDownload(previewItem)}>
                    Download
                  </Button>
                )}
                <Button type="primary" onClick={() => setPreviewItem(null)}>
                  Close
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {previewItem && (
          <div className="vad-preview-body">
            {isImageItem(previewItem) && previewItem.previewUrl ? (
              <img
                src={previewItem.previewUrl}
                alt={previewItem.name}
                className="vad-preview-img"
              />
            ) : isPdfItem(previewItem) && previewItem.previewUrl ? (
              pdfLoading ? (
                <Spin tip="Loading PDF preview..." />
              ) : pdfError ? (
                <div className="vad-preview-doc-fallback">
                  <FilePdfOutlined style={{ fontSize: 44, color: '#dc2626' }} />
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{previewItem.name}</div>
                  <div style={{ fontSize: 13, color: '#64748b' }}>{pdfError}</div>
                </div>
              ) : renderedPdfUrl ? (
                <iframe
                  src={renderedPdfUrl}
                  title={previewItem.name}
                  className="vad-preview-pdf"
                />
              ) : null
            ) : (
              <div className="vad-preview-doc-fallback">
                <div style={{ fontSize: 44, color: '#64748b' }}>
                  {getFileKind(previewItem) === 'word' ? (
                    <FileWordOutlined style={{ color: '#2563eb' }} />
                  ) : getFileKind(previewItem) === 'excel' ? (
                    <FileExcelOutlined style={{ color: '#16a34a' }} />
                  ) : (
                    <FileTextOutlined />
                  )}
                </div>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{previewItem.name}</div>
                <div style={{ fontSize: 13, color: '#64748b' }}>
                  In-browser preview is not available for this document type.
                </div>
                {(previewItem.downloadUrl || previewItem.previewUrl) && (
                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={() => handleDownload(previewItem)}
                  >
                    Download File
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
};

export default VoucherAttachmentsDropper;
