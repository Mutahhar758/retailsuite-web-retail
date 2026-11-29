import axios from 'axios';
import api from './api';

export type VoucherAttachmentEndpoint = 'Sales' | 'Purchases' | 'Payments' | 'Receipts';

export interface VoucherAttachmentDto {
  id: number;
  vType: string;
  vNo: string;
  mediaId: string;
  fileName: string;
  fileUrl?: string;
  downloadUrl?: string;
  description?: string;
  createdOn: string;
  createdBy?: string;
}

export const voucherAttachmentService = {
  async getPresignedUploadUrl(endpoint: VoucherAttachmentEndpoint, fileName: string) {
    const response = await api.post(`/api/${endpoint}/attachments/presigned-upload-url`, null, {
      params: { fileName },
    });
    const data = response?.data?.body;
    if (!data?.uploadUrl || !data?.fileId) {
      throw new Error(
        response?.data?.metadata?.message || 'Server did not return a valid upload URL for the attachment.'
      );
    }
    return data as { fileId: string; uploadUrl: string; expiresAt?: string };
  },

  async uploadAttachmentDirect(
    endpoint: VoucherAttachmentEndpoint,
    file: File
  ): Promise<{ mediaId: string; fileName: string }> {
    const { fileId, uploadUrl } = await this.getPresignedUploadUrl(endpoint, file.name);
    const formData = new FormData();
    formData.append('File', file);
    await axios.post(uploadUrl, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return { mediaId: fileId, fileName: file.name };
  },

  async getAttachments(endpoint: VoucherAttachmentEndpoint, voucherNo: string) {
    const response = await api.get(`/api/${endpoint}/${encodeURIComponent(voucherNo)}/attachments`);
    return (response?.data?.body ?? []) as VoucherAttachmentDto[];
  },

  async addAttachment(
    endpoint: VoucherAttachmentEndpoint,
    voucherNo: string,
    request: { mediaId: string; fileName?: string; description?: string }
  ) {
    const response = await api.post(
      `/api/${endpoint}/${encodeURIComponent(voucherNo)}/attachments`,
      request
    );
    return response?.data?.body as VoucherAttachmentDto;
  },

  async deleteAttachment(
    endpoint: VoucherAttachmentEndpoint,
    voucherNo: string,
    attachmentId: number
  ) {
    await api.delete(
      `/api/${endpoint}/${encodeURIComponent(voucherNo)}/attachments/${attachmentId}`
    );
  },
};
