import { UniqueConstraintError } from 'sequelize';
import { appError } from './AppError';

export const mapUniqueConstraintError = (error: UniqueConstraintError) => {
  const fields = Object.keys(error.fields ?? {});
  const sqlMessage =
    (error.parent as { sqlMessage?: string } | undefined)?.sqlMessage ?? '';
  const fingerprint = `${fields.join(' ')} ${sqlMessage}`.toLowerCase();

  if (fingerprint.includes('phone')) {
    return appError('PHONE_ALREADY_REGISTERED');
  }

  if (fingerprint.includes('email')) {
    return appError('EMAIL_ALREADY_REGISTERED');
  }

  if (fingerprint.includes('id_card')) {
    return appError('ID_CARD_ALREADY_USED');
  }

  if (fingerprint.includes('tax_code')) {
    return appError('DUPLICATE_RESOURCE', { details: 'Mã số thuế đã được sử dụng.' });
  }

  return appError('CONFLICT', { details: 'Dữ liệu đã tồn tại.' });
};
