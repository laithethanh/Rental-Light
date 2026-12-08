export interface OwnedOtpRow {
  userId: number | null;
  createdAt: Date;
}

export interface OtpLookupScope<Purpose extends string = string> {
  userId: number | null;
  target: string;
  purpose: Purpose;
  channel?: 'sms' | 'email';
}

/**
 * Điều kiện tra OTP phải luôn bao gồm userId để OTP của tài khoản này
 * không thể được dùng để xác nhận cho tài khoản khác.
 */
export const buildOtpLookupWhere = <Purpose extends string>(
  scope: OtpLookupScope<Purpose>,
): OtpLookupScope<Purpose> =>
  scope.channel === undefined
    ? { userId: scope.userId, target: scope.target, purpose: scope.purpose }
    : {
        userId: scope.userId,
        target: scope.target,
        channel: scope.channel,
        purpose: scope.purpose,
      };

/**
 * Lọc OTP theo đúng chủ sở hữu trước khi áp dụng cooldown.
 * OTP của tài khoản khác (cùng target/purpose) không được ảnh hưởng tới tài khoản hiện tại.
 */
export const latestCreatedAtForOwner = (
  rows: readonly OwnedOtpRow[],
  userId: number | null,
): Date | undefined => {
  let latest: Date | undefined;

  for (const row of rows) {
    if (row.userId !== userId) {
      continue;
    }

    if (latest === undefined || row.createdAt.getTime() > latest.getTime()) {
      latest = row.createdAt;
    }
  }

  return latest;
};
