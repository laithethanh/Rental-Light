import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  url: vi.fn(),
  privateDownloadUrl: vi.fn(),
  destroy: vi.fn(),
  config: vi.fn(),
}));

vi.mock('cloudinary', () => ({
  v2: {
    config: mocks.config,
    url: mocks.url,
    uploader: { destroy: mocks.destroy },
    utils: { private_download_url: mocks.privateDownloadUrl },
  },
}));

vi.mock('../../config/env', () => ({
  env: {
    cloudinary: {
      configured: true,
      cloudName: 'test-cloud',
      apiKey: 'test-key',
      apiSecret: 'test-secret',
      folderPrefix: 'rms/test',
    },
    upload: { signedUrlTtlSeconds: 300 },
  },
}));

import {
  buildCloudinaryPublicId,
  buildMediaUrl,
  destroyCloudinaryAsset,
} from '../../services/media/cloudinary.client';

const media = {
  publicId: 'public-id',
  format: 'webp',
  resourceType: 'image' as const,
  deliveryType: 'upload' as const,
};

beforeEach(() => {
  mocks.url.mockReset();
  mocks.privateDownloadUrl.mockReset();
  mocks.destroy.mockReset();
  mocks.url.mockReturnValue('https://cdn.example.com/public-id.webp');
  mocks.privateDownloadUrl.mockReturnValue('https://api.cloudinary.com/download?signature=x');
});

describe('buildMediaUrl', () => {
  it('builds a plain CDN URL for public uploads', () => {
    const url = buildMediaUrl(media);

    expect(url).toBe('https://cdn.example.com/public-id.webp');
    expect(mocks.url).toHaveBeenCalledWith(
      'public-id.webp',
      expect.objectContaining({ type: 'upload', secure: true }),
    );
    expect(mocks.privateDownloadUrl).not.toHaveBeenCalled();
  });

  it('builds an expiring signed download URL for authenticated images', () => {
    const before = Math.floor(Date.now() / 1000);
    const url = buildMediaUrl({ ...media, deliveryType: 'authenticated' });
    const after = Math.floor(Date.now() / 1000);

    expect(url).toBe('https://api.cloudinary.com/download?signature=x');
    expect(mocks.url).not.toHaveBeenCalled();
    expect(mocks.privateDownloadUrl).toHaveBeenCalledWith('public-id', 'webp', {
      resource_type: 'image',
      type: 'authenticated',
      expires_at: expect.any(Number),
    });

    const expiresAt = mocks.privateDownloadUrl.mock.calls[0][2].expires_at as number;
    expect(expiresAt).toBeGreaterThanOrEqual(before + 300);
    expect(expiresAt).toBeLessThanOrEqual(after + 300);
  });

  it('embeds the extension in the public id for raw assets', () => {
    buildMediaUrl({
      publicId: 'contract-id',
      format: 'pdf',
      resourceType: 'raw',
      deliveryType: 'authenticated',
    });

    expect(mocks.privateDownloadUrl).toHaveBeenCalledWith('contract-id.pdf', '', {
      resource_type: 'raw',
      type: 'authenticated',
      expires_at: expect.any(Number),
    });
  });
});

describe('Cloudinary asset lifecycle', () => {
  it('builds the folder-prefixed public id before upload', () => {
    expect(buildCloudinaryPublicId('avatar')).toMatch(/^rms\/test\/avatar\/[\w-]+$/);
  });

  it('treats ok and not found destroy results as success', async () => {
    const media = {
      publicId: 'rms/test/avatar/id',
      resourceType: 'image' as const,
      deliveryType: 'upload' as const,
    };

    mocks.destroy.mockResolvedValueOnce({ result: 'ok' });
    await expect(destroyCloudinaryAsset(media)).resolves.toBeUndefined();

    mocks.destroy.mockResolvedValueOnce({ result: 'not found' });
    await expect(destroyCloudinaryAsset(media)).resolves.toBeUndefined();
  });

  it('throws on an unexpected destroy result', async () => {
    mocks.destroy.mockResolvedValue({ result: 'partial' });

    await expect(
      destroyCloudinaryAsset({
        publicId: 'rms/test/avatar/id',
        resourceType: 'image',
        deliveryType: 'upload',
      }),
    ).rejects.toThrow('Cloudinary destroy failed');
  });
});
