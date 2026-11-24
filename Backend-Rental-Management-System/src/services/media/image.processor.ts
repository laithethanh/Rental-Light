import { createHash, randomUUID } from 'node:crypto';
import { open, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { env } from '../../config/env';
import type { ProcessedImage, UploadTarget } from '../../types/upload';
import { appError } from '../../utils/AppError';
import { Semaphore } from '../../utils/semaphore';
import { IMAGE_QUALITY_LADDER, IMAGE_SCALE_LADDER } from './media.constants';

const processSemaphore = new Semaphore(env.upload.processConcurrency);

const detectImageFormat = (head: Buffer): 'jpeg' | 'png' | 'webp' | null => {
  if (head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return 'jpeg';
  }

  if (
    head.length >= 8 &&
    head[0] === 0x89 &&
    head[1] === 0x50 &&
    head[2] === 0x4e &&
    head[3] === 0x47 &&
    head[4] === 0x0d &&
    head[5] === 0x0a &&
    head[6] === 0x1a &&
    head[7] === 0x0a
  ) {
    return 'png';
  }

  if (
    head.length >= 12 &&
    head.toString('ascii', 0, 4) === 'RIFF' &&
    head.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
};

const readHead = async (path: string): Promise<Buffer> => {
  const handle = await open(path, 'r');

  try {
    const buffer = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};

const isPixelLimitError = (error: unknown): boolean =>
  error instanceof Error && /pixel limit/i.test(error.message);

const processImageUnbounded = async (
  inputPath: string,
  target: UploadTarget,
): Promise<ProcessedImage> => {
  const head = await readHead(inputPath);
  const detected = detectImageFormat(head);

  if (detected === null) {
    throw appError('UPLOAD_TYPE_NOT_ALLOWED');
  }

  let metadata: sharp.Metadata;

  try {
    metadata = await sharp(inputPath, {
      failOn: 'error',
      limitInputPixels: env.upload.maxImagePixels,
    }).metadata();
  } catch (error: unknown) {
    if (isPixelLimitError(error)) {
      throw appError('UPLOAD_TOO_LARGE');
    }

    throw appError('UPLOAD_CONTENT_MISMATCH');
  }

  if (metadata.format !== detected || metadata.width === undefined || metadata.height === undefined) {
    throw appError('UPLOAD_CONTENT_MISMATCH');
  }

  if (metadata.width * metadata.height > env.upload.maxImagePixels) {
    throw appError('UPLOAD_TOO_LARGE');
  }

  const outputFormat = target.forcePng ? 'png' : 'webp';
  const mimeType = target.forcePng ? 'image/png' : 'image/webp';
  const outputPath = join(dirname(inputPath), `${randomUUID()}.${outputFormat}`);

  for (const scale of IMAGE_SCALE_LADDER) {
    const width = Math.max(1, Math.round(target.maxWidth * scale));
    const height = Math.max(1, Math.round(target.maxHeight * scale));

    for (const quality of IMAGE_QUALITY_LADDER) {
      let pipeline = sharp(inputPath, {
        failOn: 'error',
        limitInputPixels: env.upload.maxImagePixels,
      })
        .rotate()
        .toColourspace('srgb');

      pipeline =
        target.fit === 'cover'
          ? pipeline.resize(width, height, { fit: 'cover', position: 'attention' })
          : pipeline.resize(width, height, { fit: 'inside', withoutEnlargement: true });

      let result: Awaited<ReturnType<typeof pipeline.toBuffer>>;

      try {
        result = target.forcePng
          ? await pipeline
              .png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true })
              .toBuffer({ resolveWithObject: true })
          : await pipeline
              .webp({ quality, effort: 4, smartSubsample: true })
              .toBuffer({ resolveWithObject: true });
      } catch (error: unknown) {
        if (isPixelLimitError(error)) {
          throw appError('UPLOAD_TOO_LARGE');
        }

        throw appError('UPLOAD_CONTENT_MISMATCH');
      }

      if (result.data.byteLength <= env.upload.maxStoredBytes) {
        await writeFile(outputPath, result.data);

        return {
          path: outputPath,
          mimeType,
          format: outputFormat,
          width: result.info.width,
          height: result.info.height,
          bytes: result.data.byteLength,
          sha256: createHash('sha256').update(result.data).digest('hex'),
        };
      }
    }
  }

  throw appError('UPLOAD_TOO_LARGE');
};

export const processImage = (
  inputPath: string,
  target: UploadTarget,
): Promise<ProcessedImage> => processSemaphore.run(() => processImageUnbounded(inputPath, target));
