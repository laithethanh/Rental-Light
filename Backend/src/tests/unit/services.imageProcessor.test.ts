import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { env } from '../../config/env';
import { IMAGE_UPLOAD_TARGETS } from '../../services/media/media.constants';
import { processImage } from '../../services/media/image.processor';

let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'rms-image-'));
});

afterEach(async () => {
  await rm(directory, { recursive: true, force: true });
});

describe('processImage', () => {
  it('resizes, converts to WebP and hashes the avatar output', async () => {
    const input = join(directory, 'input.png');
    await sharp({
      create: {
        width: 600,
        height: 400,
        channels: 3,
        background: { r: 20, g: 80, b: 160 },
      },
    })
      .png()
      .toFile(input);

    const result = await processImage(input, IMAGE_UPLOAD_TARGETS.avatar);

    expect(result).toMatchObject({
      format: 'webp',
      mimeType: 'image/webp',
      width: 512,
      height: 512,
    });
    expect(result.path.endsWith('.webp')).toBe(true);
    expect(result.bytes).toBeGreaterThan(0);
    expect(result.bytes).toBeLessThanOrEqual(env.upload.maxStoredBytes);
    expect(result.sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it('keeps PNG for QR/logo targets', async () => {
    const input = join(directory, 'logo.png');
    await sharp({
      create: {
        width: 1200,
        height: 800,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 0 },
      },
    })
      .png()
      .toFile(input);

    const result = await processImage(input, IMAGE_UPLOAD_TARGETS.app_logo);

    expect(result).toMatchObject({
      format: 'png',
      mimeType: 'image/png',
    });
    expect(result.width).toBeLessThanOrEqual(1024);
    expect(result.height).toBeLessThanOrEqual(1024);
    expect(result.path.endsWith('.png')).toBe(true);
  });

  it('rejects unsupported magic bytes', async () => {
    const input = join(directory, 'file.bin');
    await writeFile(input, Buffer.from('not an image'));

    await expect(processImage(input, IMAGE_UPLOAD_TARGETS.avatar)).rejects.toMatchObject({
      code: 'UPLOAD_TYPE_NOT_ALLOWED',
    });
  });

  it('maps decode failures during transformation to UPLOAD_CONTENT_MISMATCH', async () => {
    const input = join(directory, 'truncated.png');
    await writeFile(
      input,
      Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
        'base64',
      ),
    );

    await expect(processImage(input, IMAGE_UPLOAD_TARGETS.avatar)).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });
  });

  it('rejects files whose content does not match the signature', async () => {
    const input = join(directory, 'fake.png');
    await writeFile(
      input,
      Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from('not a png body'),
      ]),
    );

    await expect(processImage(input, IMAGE_UPLOAD_TARGETS.avatar)).rejects.toMatchObject({
      code: 'UPLOAD_CONTENT_MISMATCH',
    });
  });
});
