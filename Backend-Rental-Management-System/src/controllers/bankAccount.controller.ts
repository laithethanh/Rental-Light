import type { Request, Response } from 'express';
import {
  createMyBankAccount,
  deactivateMyBankAccount,
  listMyBankAccounts,
  setDefaultBankAccount as setDefaultBankAccountService,
  updateMyBankAccount,
} from '../services/bankAccount.service';
import { sendBankAccountChangeOtp } from '../services/otp.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  BankAccountReauthInput,
  CreateBankAccountInput,
  UpdateBankAccountInput,
} from '../validators/bankAccount.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

export const listBankAccounts = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const accounts = await listMyBankAccounts(auth.userId);

  ApiResponse.success(res, { accounts }, 'Lấy danh sách tài khoản ngân hàng thành công.', 200);
};

export const requestBankAccountChangeOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const result = await sendBankAccountChangeOtp(auth.userId);

  ApiResponse.success(res, result, 'Mã OTP xác thực tài khoản ngân hàng đã được gửi.', 200);
};

export const createBankAccount = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as CreateBankAccountInput;
  const account = await createMyBankAccount(
    auth.userId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, { account }, 'Thêm tài khoản ngân hàng thành công.', 201);
};

export const updateBankAccount = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { accountId } = req.params as unknown as { accountId: number };
  const payload = req.body as UpdateBankAccountInput;
  const account = await updateMyBankAccount(
    auth.userId,
    accountId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, { account }, 'Cập nhật tài khoản ngân hàng thành công.', 200);
};

export const setDefaultBankAccount = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { accountId } = req.params as unknown as { accountId: number };
  const payload = req.body as BankAccountReauthInput;
  const account = await setDefaultBankAccountService(
    auth.userId,
    accountId,
    payload.otpCode,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { account },
    'Đặt tài khoản ngân hàng mặc định thành công.',
    200,
  );
};

export const deactivateBankAccount = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { accountId } = req.params as unknown as { accountId: number };
  const payload = req.body as BankAccountReauthInput;
  await deactivateMyBankAccount(
    auth.userId,
    accountId,
    payload.otpCode,
    getRequestContext(req),
  );

  res.status(204).end();
};
