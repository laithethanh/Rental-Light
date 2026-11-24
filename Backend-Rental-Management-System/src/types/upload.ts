import type { MediaPurpose } from '../models/media.models';

export interface ProcessedImage {
  path: string;
  mimeType: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
}

export interface UploadTarget {
  purpose: MediaPurpose;
  deliveryType: 'upload' | 'authenticated';
  maxWidth: number;
  maxHeight: number;
  fit: 'inside' | 'cover';
  forcePng: boolean;
}

declare global {
  namespace Express {
    interface Request {
      file?: Express.Multer.File;
    }
  }
}
