import { describe, expect, it } from 'vitest';
import type { UniqueConstraintError } from 'sequelize';
import { mapUniqueConstraintError } from '../../utils/sequelizeErrors';

const uniqueError = (
  fields: Record<string, unknown>,
  sqlMessage = '',
): UniqueConstraintError =>
  ({
    fields,
    parent: { sqlMessage },
  }) as unknown as UniqueConstraintError;

describe('Sequelize error mapping', () => {
  it('ánh xạ trùng số điện thoại', () => {
    const mapped = mapUniqueConstraintError(uniqueError({ phone: '0901234567' }));

    expect(mapped.code).toBe('PHONE_ALREADY_REGISTERED');
    expect(mapped.statusCode).toBe(409);
  });

  it('ánh xạ trùng email', () => {
    const mapped = mapUniqueConstraintError(
      uniqueError({}, "Duplicate entry for key 'users.uq_users_email' (email)"),
    );

    expect(mapped.code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  it('ánh xạ trùng CCCD', () => {
    const mapped = mapUniqueConstraintError(uniqueError({ id_card_hash: 'abc' }));

    expect(mapped.code).toBe('ID_CARD_ALREADY_USED');
  });

  it('ánh xạ trùng mã số thuế với thông điệp riêng', () => {
    const mapped = mapUniqueConstraintError(uniqueError({}, 'Duplicate tax_code'));

    expect(mapped.code).toBe('DUPLICATE_RESOURCE');
    expect(mapped.details).toBe('Mã số thuế đã được sử dụng.');
  });

  it('trả về CONFLICT cho trường hợp không xác định', () => {
    const mapped = mapUniqueConstraintError(uniqueError({ slug: 'abc' }));

    expect(mapped.code).toBe('CONFLICT');
    expect(mapped.statusCode).toBe(409);
    expect(mapped.details).toBe('Dữ liệu đã tồn tại.');
  });

  it('xử lý lỗi thiếu fields và parent', () => {
    const mapped = mapUniqueConstraintError({
      fields: undefined,
      parent: undefined,
    } as unknown as UniqueConstraintError);

    expect(mapped.code).toBe('CONFLICT');
  });
});
