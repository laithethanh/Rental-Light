import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { listAdminUsersQuerySchema } from '../../validators/admin.validator';
import { emailSchema, phoneSchema } from '../../validators/common.validator';
import { normalizeVietnamesePhone } from '../../utils/phone';

const VALID_PHONES = [
  '0901234567',
  '0912345678',
  '0387654321',
  '0567890123',
  '0777777777',
  '0888888888',
  '0999999999',
] as const;

const validPhone = fc.constantFrom(...VALID_PHONES);
const separator = fc.constantFrom(' ', '.', '-', '(', ')');
const separators = fc.array(separator, { maxLength: 6 });

const interleave = (digits: string, seps: string[]): string =>
  digits
    .split('')
    .map((digit, index) => `${digit}${seps[index] ?? ''}`)
    .join('');

describe('phone normalization properties', () => {
  it('always produces a canonical, idempotent E.164 value for valid input', () => {
    fc.assert(
      fc.property(validPhone, (phone) => {
        const first = normalizeVietnamesePhone(phone);

        expect(first.ok).toBe(true);

        if (!first.ok) {
          return;
        }

        expect(first.value).toMatch(/^\+84\d{9}$/);

        const second = normalizeVietnamesePhone(first.value);
        expect(second).toEqual({ ok: true, value: first.value });
      }),
    );
  });

  it('ignores injected separators in a canonical number', () => {
    fc.assert(
      fc.property(
        validPhone.map((phone) => {
          const normalized = normalizeVietnamesePhone(phone);
          if (!normalized.ok) {
            throw new Error(`fixture phone rejected: ${phone}`);
          }

          return normalized.value;
        }),
        separators,
        (canonical, seps) => {
          expect(normalizeVietnamesePhone(interleave(canonical, seps))).toEqual({
            ok: true,
            value: canonical,
          });
        },
      ),
    );
  });

  it('never returns a non-canonical value for arbitrary input', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 30 }), (input) => {
        const result = normalizeVietnamesePhone(input);

        if (!result.ok) {
          return;
        }

        expect(result.value).toMatch(/^\+84\d{9}$/);
        expect(normalizeVietnamesePhone(result.value)).toEqual(result);
      }),
    );
  });

  it('rejects foreign numbers', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('+14155552671', '+447911123456', '+8613800138000'),
        (foreign) => {
          expect(normalizeVietnamesePhone(foreign).ok).toBe(false);
        },
      ),
    );
  });

  it('keeps the phone schema aligned with the utility', () => {
    fc.assert(
      fc.property(validPhone, (phone) => {
        const parsed = phoneSchema.safeParse(phone);
        const expected = normalizeVietnamesePhone(phone);

        expect(parsed.success).toBe(expected.ok);

        if (parsed.success && expected.ok) {
          expect(parsed.data).toBe(expected.value);
        }
      }),
    );
  });
});

describe('email normalization properties', () => {
  const emailLocalPart = fc
    .array(fc.constantFrom(...'abcdefghijklmnopqrstuvwxyz0123456789'.split('')), {
      minLength: 1,
      maxLength: 15,
    })
    .map((chars) => chars.join(''));
  const simpleEmail = fc
    .tuple(emailLocalPart, fc.constantFrom('example.com', 'mail.example.vn', 'test.local'))
    .map(([local, domain]) => `${local}@${domain}`);

  it('lowercases and trims accepted addresses', () => {
    fc.assert(
      fc.property(simpleEmail, (email) => {
        expect(emailSchema.parse(`  ${email.toUpperCase()} `)).toBe(email.toLowerCase());
      }),
    );
  });
});

describe('admin user pagination properties', () => {
  it('accepts any page and limit inside the allowed range unchanged', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 1, max: 100 }),
        (page, limit) => {
          const parsed = listAdminUsersQuerySchema.parse({
            page: String(page),
            limit: String(limit),
          });

          expect(parsed.page).toBe(page);
          expect(parsed.limit).toBe(limit);
        },
      ),
    );
  });

  it('rejects every limit outside 1..100', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ min: 101, max: 1_000_000 }),
          fc.integer({ min: -1_000_000, max: 0 }),
        ),
        (limit) => {
          expect(listAdminUsersQuerySchema.safeParse({ limit: String(limit) }).success).toBe(
            false,
          );
        },
      ),
    );
  });

  it('rejects every page below 1', () => {
    fc.assert(
      fc.property(fc.integer({ min: -1_000_000, max: 0 }), (page) => {
        expect(listAdminUsersQuerySchema.safeParse({ page: String(page) }).success).toBe(false);
      }),
    );
  });

  it('applies the documented defaults when omitted', () => {
    expect(listAdminUsersQuerySchema.parse({})).toMatchObject({ page: 1, limit: 20 });
  });
});
