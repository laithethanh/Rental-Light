import argon2 from 'argon2';
import { env } from '../config/env';

export const hashPassword = (plainPassword: string): Promise<string> =>
  argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: env.auth.argon2.memoryKib,
    timeCost: env.auth.argon2.timeCost,
    parallelism: env.auth.argon2.parallelism,
  });

export const verifyPassword = (hash: string, plainPassword: string): Promise<boolean> =>
  argon2.verify(hash, plainPassword);
