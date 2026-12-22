import { UniqueConstraintError } from 'sequelize';
import { appError } from './AppError';

const matches = (fingerprint: string, fragments: string[]): boolean =>
  fragments.some((fragment) => fingerprint.includes(fragment));

export const mapUniqueConstraintError = (error: UniqueConstraintError) => {
  const fields = Object.keys(error.fields ?? {});
  const sqlMessage =
    (error.parent as { sqlMessage?: string } | undefined)?.sqlMessage ?? '';
  const fingerprint = `${fields.join(' ')} ${sqlMessage}`.toLowerCase();
  const compact = fingerprint.replace(/[^a-z0-9]/g, '');

  if (matches(compact, ['phone'])) {
    return appError('PHONE_ALREADY_REGISTERED');
  }

  if (matches(compact, ['email'])) {
    return appError('EMAIL_ALREADY_REGISTERED');
  }

  if (matches(compact, ['idcard', 'identitynumber', 'citizenid'])) {
    return appError('ID_CARD_ALREADY_USED');
  }

  if (matches(compact, ['uqbankonedefault', 'defaultkey'])) {
    return appError('BANK_DEFAULT_CONFLICT');
  }

  if (matches(compact, ['uqbankaccount', 'accountnumberhash', 'bankaccountnumber'])) {
    return appError('BANK_ACCOUNT_DUPLICATE');
  }

  if (matches(compact, ['uquserroleactive', 'userroleactivekey'])) {
    return appError('ROLE_ALREADY_ASSIGNED');
  }

  if (matches(compact, ['taxcode'])) {
    return appError('DUPLICATE_RESOURCE', { details: 'Mã số thuế đã được sử dụng.' });
  }

  if (matches(compact, ['uqdepositoneactive', 'depositactivekey'])) {
    return appError('DEPOSIT_ROOM_ALREADY_HELD');
  }

  if (matches(compact, ['depositcode'])) {
    return appError('DEPOSIT_CODE_TAKEN');
  }

  if (matches(compact, ['contractcode'])) {
    return appError('CONTRACT_CODE_TAKEN');
  }

  if (matches(compact, ['uqcontractoneopenperroom', 'contractopenkey'])) {
    return appError('CONTRACT_ROOM_HAS_OPEN_CONTRACT');
  }

  if (matches(compact, ['uqonerepresentative', 'contractoccupantrepkey'])) {
    return appError('OCCUPANT_REPRESENTATIVE_CONFLICT');
  }

  if (matches(compact, ['uqhandover', 'handovercontracttype'])) {
    return appError('HANDOVER_ALREADY_EXISTS');
  }

  if (matches(compact, ['uqrentchange', 'rentchangecontracteffective'])) {
    return appError('RENT_CHANGE_DATE_TAKEN');
  }

  if (matches(compact, ['uqusageperiod', 'usageperiod'])) {
    return appError('METER_READING_DUPLICATE');
  }

  if (matches(compact, ['uqbillperiod', 'billperiod'])) {
    return appError('BILL_PERIOD_EXISTS');
  }

  if (matches(compact, ['billcode'])) {
    return appError('BILL_CODE_TAKEN');
  }

  if (matches(compact, ['uqallocpaymentbill', 'allocpaymentbill'])) {
    return appError('ALLOCATION_DUPLICATE');
  }

  if (matches(compact, ['paymentcode'])) {
    return appError('PAYMENT_CODE_TAKEN');
  }

  if (matches(compact, ['uqrefundtransferidempotency'])) {
    return appError('IDEMPOTENCY_IN_PROGRESS');
  }

  if (matches(compact, ['refundtransfer'])) {
    return appError('REFUND_TRANSFER_DUPLICATE');
  }

  if (matches(compact, ['uqpaymentrefundactivepayment', 'activepaymentkey'])) {
    return appError('PAYMENT_REFUND_ALREADY_EXISTS');
  }

  if (matches(compact, ['uqpaymentrefundidempotency', 'uqlandlordpayoutidempotency'])) {
    return appError('IDEMPOTENCY_IN_PROGRESS');
  }

  if (matches(compact, ['uqpaymentrefundcode', 'refundcode'])) {
    return appError('DUPLICATE_RESOURCE', { details: 'Mã hoàn tiền đã tồn tại.' });
  }

  if (matches(compact, ['uqlandlordpayoutcode', 'payoutcode'])) {
    return appError('DUPLICATE_RESOURCE', { details: 'Mã kỳ chi trả đã tồn tại.' });
  }

  if (matches(compact, ['uqpayoutitemactivepayment', 'payoutitemactivekey'])) {
    return appError('CONFLICT', { details: 'Giao dịch đã thuộc một kỳ chi trả khác.' });
  }

  if (matches(compact, ['uqpayoutrecoveryrefund', 'uqpayoutrecoveryitem'])) {
    return appError('PAYOUT_RECOVERY_INVALID_STATE');
  }

  return appError('CONFLICT', { details: 'Dữ liệu đã tồn tại.' });
};
