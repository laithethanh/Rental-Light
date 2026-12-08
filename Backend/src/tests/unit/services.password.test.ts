import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../services/password.service';

describe('Password service', () => {
  it('băm mật khẩu bằng argon2id', async () => {
    const hash = await hashPassword('correct horse battery staple');

    expect(hash).toMatch(/^\$argon2id\$/);
    expect(hash).not.toContain('correct horse battery staple');
  });

  it('xác thực đúng và sai mật khẩu', async () => {
    const hash = await hashPassword('correct horse battery staple');

    await expect(verifyPassword(hash, 'correct horse battery staple')).resolves.toBe(true);
    await expect(verifyPassword(hash, 'wrong password')).resolves.toBe(false);
  });

  it('tạo salt khác nhau cho cùng mật khẩu', async () => {
    const first = await hashPassword('same-password');
    const second = await hashPassword('same-password');

    expect(first).not.toBe(second);
  });
});
