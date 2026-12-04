import { describe, expect, it } from 'vitest';
import {
  completeUploadSchema,
  presignUploadSchema,
  signedFileQuerySchema,
  uploadPurposeParamSchema,
} from '../../validators/uploads.validator';

describe('upload validators', () => {
  it('normalizes a valid presign request', () => {
    const parsed = presignUploadSchema.parse({
      purpose: 'avatar',
      fileName: '  profile photo.png  ',
      mimeType: ' image/png ',
      size: 1024,
    });

    expect(parsed).toEqual({
      purpose: 'avatar',
      fileName: 'profile photo.png',
      mimeType: 'image/png',
      size: 1024,
    });
  });

  it('rejects unknown purposes, empty names, and invalid file sizes', () => {
    const base = {
      purpose: 'avatar',
      fileName: 'avatar.png',
      mimeType: 'image/png',
      size: 1024,
    };

    expect(presignUploadSchema.safeParse({ ...base, purpose: 'unknown' }).success).toBe(false);
    expect(presignUploadSchema.safeParse({ ...base, fileName: '  ' }).success).toBe(false);
    expect(presignUploadSchema.safeParse({ ...base, size: 0 }).success).toBe(false);
    expect(presignUploadSchema.safeParse({ ...base, size: 1.5 }).success).toBe(false);
    expect(presignUploadSchema.safeParse({ ...base, size: -1 }).success).toBe(false);
  });

  it('validates route purpose and complete-upload identifiers', () => {
    expect(uploadPurposeParamSchema.parse({ purpose: 'avatar' }).purpose).toBe('avatar');
    expect(uploadPurposeParamSchema.safeParse({ purpose: 'unknown' }).success).toBe(false);

    expect(
      completeUploadSchema.parse({ mediaId: '12', objectKey: '  uploads/avatar.webp  ' }),
    ).toEqual({ mediaId: 12, objectKey: 'uploads/avatar.webp' });
    expect(completeUploadSchema.safeParse({ mediaId: '0' }).success).toBe(false);
    expect(completeUploadSchema.safeParse({ mediaId: 1, objectKey: '  ' }).success).toBe(false);
  });

  it('requires exactly one signed-file identifier', () => {
    expect(signedFileQuerySchema.parse({ mediaId: '8' })).toEqual({ mediaId: 8 });
    expect(signedFileQuerySchema.parse({ key: '  uploads/private/file.webp  ' })).toEqual({
      key: 'uploads/private/file.webp',
    });

    expect(signedFileQuerySchema.safeParse({}).success).toBe(false);
    expect(signedFileQuerySchema.safeParse({ mediaId: '8', key: 'uploads/file.webp' }).success).toBe(
      false,
    );
    expect(signedFileQuerySchema.safeParse({ mediaId: '0' }).success).toBe(false);
    expect(signedFileQuerySchema.safeParse({ key: '  ' }).success).toBe(false);
  });
});
