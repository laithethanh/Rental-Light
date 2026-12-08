export interface VietQrInput {
  bankBin: string | null;
  bankName: string;
  accountNumber: string;
  accountName: string;
  amount: string;
  addInfo: string;
}

const buildQuery = (values: Record<string, string>): string =>
  Object.entries(values)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');

export const buildVietQrImageUrl = (input: VietQrInput): string => {
  const bank = input.bankBin ?? input.bankName;
  const query = buildQuery({
    amount: input.amount,
    addInfo: input.addInfo,
    accountName: input.accountName,
  });

  return `https://img.vietqr.io/image/${bank}-${input.accountNumber}-compact2.png?${query}`;
};
