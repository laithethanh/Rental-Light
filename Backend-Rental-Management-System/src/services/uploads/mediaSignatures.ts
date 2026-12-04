import { open } from 'node:fs/promises';

export const readHead = async (path: string, length = 12): Promise<Buffer> => {
  const handle = await open(path, 'r');

  try {
    const buffer = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
};

export const isPdfHead = (head: Buffer): boolean =>
  head.length >= 5 && head.subarray(0, 5).toString('ascii') === '%PDF-';
