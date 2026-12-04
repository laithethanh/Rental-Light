import { z } from 'zod';
import { MEDIA_PURPOSES } from '../models/media.models';

export const presignUploadSchema = z.object({
  purpose: z.enum(MEDIA_PURPOSES),
  fileName: z
    .string()
    .trim()
    .min(1, 'Tên tệp không được để trống.')
    .max(255, 'Tên tệp không được vượt quá 255 ký tự.'),
  mimeType: z
    .string()
    .trim()
    .min(3, 'Kiểu nội dung tệp không hợp lệ.')
    .max(100, 'Kiểu nội dung tệp không hợp lệ.'),
  size: z
    .number()
    .int('Kích thước tệp phải là số nguyên.')
    .positive('Kích thước tệp phải lớn hơn 0.'),
});

export const uploadPurposeParamSchema = z.object({
  purpose: z.enum(MEDIA_PURPOSES),
});

export const completeUploadSchema = z.object({
  mediaId: z.coerce
    .number()
    .int('Mã tệp không hợp lệ.')
    .positive('Mã tệp không hợp lệ.'),
  objectKey: z.string().trim().min(1).max(512).optional(),
});

export const signedFileQuerySchema = z
  .object({
    mediaId: z.coerce
      .number()
      .int('Mã tệp không hợp lệ.')
      .positive('Mã tệp không hợp lệ.')
      .optional(),
    key: z.string().trim().min(1).max(512).optional(),
  })
  .refine((value) => (value.mediaId !== undefined) !== (value.key !== undefined), {
    message: 'Chỉ được truyền một trong mediaId hoặc key.',
    path: ['mediaId'],
  });

export type PresignUploadInput = z.infer<typeof presignUploadSchema>;
export type UploadPurposeParams = z.infer<typeof uploadPurposeParamSchema>;
export type CompleteUploadBody = z.infer<typeof completeUploadSchema>;
export type SignedFileQuery = z.infer<typeof signedFileQuerySchema>;
