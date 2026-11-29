import { useCallback, useEffect, useRef, useState } from 'react';
import { message } from 'antd';
import {
  voucherAttachmentService,
  type VoucherAttachmentDto,
  type VoucherAttachmentEndpoint,
} from '../services/voucherAttachmentService';
import type { VoucherAttachmentItem } from '../components/common/VoucherAttachmentsDropper';

const mapDtoToItem = (dto: VoucherAttachmentDto): VoucherAttachmentItem => ({
  id: `saved-${dto.id}`,
  attachmentId: dto.id,
  mediaId: dto.mediaId,
  name: dto.fileName || 'Attachment',
  mimeType: '',
  previewUrl: dto.fileUrl,
  downloadUrl: dto.downloadUrl || dto.fileUrl,
  isLocal: false,
});

export function useVoucherAttachments(
  endpoint: VoucherAttachmentEndpoint,
  voucherNo?: string,
  isEdit?: boolean
) {
  const [attachments, setAttachments] = useState<VoucherAttachmentItem[]>([]);
  const [attachmentsLoading, setAttachmentsLoading] = useState(false);
  const removedSavedIdsRef = useRef<number[]>([]);

  const loadAttachments = useCallback(
    async (targetVoucherNo: string) => {
      try {
        setAttachmentsLoading(true);
        const list = await voucherAttachmentService.getAttachments(endpoint, targetVoucherNo);
        setAttachments(list.map(mapDtoToItem));
        removedSavedIdsRef.current = [];
      } catch (err) {
        console.error(`Failed to load ${endpoint} attachments`, err);
      } finally {
        setAttachmentsLoading(false);
      }
    },
    [endpoint]
  );

  useEffect(() => {
    if (isEdit && voucherNo && voucherNo !== 'new') {
      loadAttachments(voucherNo);
    } else {
      setAttachments([]);
      removedSavedIdsRef.current = [];
    }
  }, [isEdit, voucherNo, loadAttachments]);

  const handleRemoveSaved = useCallback((attachmentId: number) => {
    if (!removedSavedIdsRef.current.includes(attachmentId)) {
      removedSavedIdsRef.current.push(attachmentId);
    }
  }, []);

  const resetAttachments = useCallback(() => {
    setAttachments([]);
    removedSavedIdsRef.current = [];
  }, []);

  const syncAttachments = useCallback(
    async (targetVoucherNo: string, reloadAfter = false) => {
      const idsToDelete = [...removedSavedIdsRef.current];
      const localFiles = attachments.filter((item) => item.isLocal && item.file);

      if (idsToDelete.length === 0 && localFiles.length === 0) {
        return;
      }

      setAttachmentsLoading(true);
      const failures: string[] = [];

      try {
        for (const attachmentId of idsToDelete) {
          try {
            await voucherAttachmentService.deleteAttachment(endpoint, targetVoucherNo, attachmentId);
          } catch (err: any) {
            failures.push(`delete #${attachmentId}`);
            console.error('Failed to delete attachment', err);
          }
        }
        removedSavedIdsRef.current = [];

        for (const item of localFiles) {
          if (!item.file) continue;
          try {
            const { mediaId, fileName } = await voucherAttachmentService.uploadAttachmentDirect(
              endpoint,
              item.file
            );
            await voucherAttachmentService.addAttachment(endpoint, targetVoucherNo, {
              mediaId,
              fileName,
              description: item.name,
            });
          } catch (err: any) {
            failures.push(item.name);
            console.error(`Failed to upload attachment "${item.name}"`, err);
          }
        }

        if (failures.length > 0) {
          message.warning(
            `Voucher saved, but some attachment changes failed (${failures.join(', ')}).`
          );
        }

        if (reloadAfter) {
          await loadAttachments(targetVoucherNo);
        }
      } finally {
        setAttachmentsLoading(false);
      }
    },
    [attachments, endpoint, loadAttachments]
  );

  return {
    attachments,
    setAttachments,
    attachmentsLoading,
    handleRemoveSaved,
    syncAttachments,
    resetAttachments,
  };
}
