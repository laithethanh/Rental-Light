import { describe, expect, it, vi } from 'vitest';

vi.mock('../../config/env', () => ({
  env: { cloudinary: { folderPrefix: 'rms/test' } },
}));

import {
  buildObjectKey,
  buildObjectKeyFromPublicId,
  normalizePublicId,
  splitObjectKey,
} from '../../services/uploads/objectKey';

describe('upload object keys', () => {
  it('builds public keys without the owner segment', () => {
    const key = buildObjectKey({
      purpose: 'avatar',
      ownerId: 7,
      format: 'webp',
      deliveryType: 'upload',
    });

    expect(key).toMatch(
      /^rms\/test\/public\/avatar\/\d{4}\/[0-9a-f-]+\.webp$/,
    );
  });

  it('builds private keys with the owner segment', () => {
    const key = buildObjectKey({
      purpose: 'payment_proof',
      ownerId: 7,
      format: 'pdf',
      deliveryType: 'authenticated',
    });

    expect(key).toMatch(
      /^rms\/test\/private\/payment_proof\/7\/\d{4}\/[0-9a-f-]+\.pdf$/,
    );
  });

  it('splits and normalizes extensions exactly once', () => {
    expect(splitObjectKey('rms/test/private/file.pdf', 'pdf')).toEqual({
      publicId: 'rms/test/private/file',
      objectKey: 'rms/test/private/file.pdf',
    });

    expect(normalizePublicId('rms/test/private/file.pdf', 'pdf')).toBe(
      'rms/test/private/file',
    );
    expect(normalizePublicId('rms/test/private/file', 'pdf')).toBe(
      'rms/test/private/file',
    );
    expect(
      buildObjectKeyFromPublicId('rms/test/private/file.pdf', 'pdf'),
    ).toBe('rms/test/private/file.pdf');
  });
});
