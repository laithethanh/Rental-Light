import type { Request, Response } from 'express';
import { deleteMyAccount } from '../services/accountDeletion.service';
import {
  confirmContactChange as confirmContactChangeService,
  requestContactChangeOtp as requestContactChangeOtpService,
} from '../services/contactChange.service';
import {
  confirmContactVerification as confirmContactVerificationService,
  requestContactVerifyOtp as requestContactVerifyOtpService,
} from '../services/contactVerification.service';
import {
  attachMyAvatar as attachMyAvatarService,
  deleteMyAvatar as deleteMyAvatarService,
  getMyProfile,
  updateMyProfile,
} from '../services/profile.service';
import { getEffectivePermissions } from '../services/rbac.service';
import { listActiveSessions, revokeOwnSession } from '../services/session.service';
import { getAuthenticatedUser } from '../services/user.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { clearRefreshCookie } from '../utils/cookie';
import { getRequestContext } from '../utils/requestContext';
import type {
  AttachAvatarInput,
  ContactChangeConfirmInput,
  ContactChangeRequestInput,
  ContactVerifyConfirmInput,
  ContactVerifyRequestInput,
  DeleteMeInput,
  UpdateMeInput,
} from '../validators/me.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

export const getMe = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await getMyProfile(auth.userId);

  ApiResponse.success(res, result, 'Lấy hồ sơ thành công.', 200);
};

export const updateMe = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as UpdateMeInput;
  const user = await updateMyProfile(auth.userId, payload);

  ApiResponse.success(res, { user }, 'Cập nhật hồ sơ thành công.', 200);
};

export const attachMyAvatar = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as AttachAvatarInput;
  const user = await attachMyAvatarService(auth.userId, payload.mediaId);

  ApiResponse.success(res, { user }, 'Cập nhật ảnh đại diện thành công.', 200);
};

export const deleteMyAvatar = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const user = await deleteMyAvatarService(auth.userId);

  ApiResponse.success(res, { user }, 'Đã xóa ảnh đại diện.', 200);
};

export const requestContactChangeOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as ContactChangeRequestInput;
  const result = await requestContactChangeOtpService(auth.userId, payload);

  ApiResponse.success(
    res,
    result,
    'Mã OTP đã được gửi tới thông tin liên hệ mới.',
    200,
  );
};

export const confirmContactChange = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as ContactChangeConfirmInput;
  const result = await confirmContactChangeService(
    auth.userId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Cập nhật thông tin liên hệ thành công.', 200);
};

export const requestContactVerifyOtp = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as ContactVerifyRequestInput;
  const result = await requestContactVerifyOtpService(auth.userId, payload);

  ApiResponse.success(
    res,
    result,
    'Mã OTP đã được gửi tới thông tin liên hệ cần xác thực.',
    200,
  );
};

export const confirmContactVerification = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as ContactVerifyConfirmInput;
  const result = await confirmContactVerificationService(
    auth.userId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Xác thực thông tin liên hệ thành công.', 200);
};

export const getMyPermissions = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  await getAuthenticatedUser(auth.userId);
  const permissions = await getEffectivePermissions(auth.userId);

  ApiResponse.success(res, { permissions }, 'Lấy danh sách quyền thành công.', 200);
};

export const getMySessions = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  await getAuthenticatedUser(auth.userId);
  const sessions = await listActiveSessions(auth.userId, auth.sessionId);

  ApiResponse.success(res, { sessions }, 'Lấy danh sách phiên đăng nhập thành công.', 200);
};

export const revokeMySession = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { sessionId } = req.params as unknown as { sessionId: number };
  const result = await revokeOwnSession(
    auth.userId,
    sessionId,
    auth.sessionId,
    getRequestContext(req),
  );

  if (result.wasCurrent) {
    clearRefreshCookie(res);
  }

  ApiResponse.success(
    res,
    result,
    result.revoked
      ? 'Đã thu hồi phiên đăng nhập.'
      : 'Phiên đăng nhập đã được thu hồi trước đó.',
    200,
  );
};

export const deleteMe = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as DeleteMeInput;

  await deleteMyAccount(auth.userId, payload, getRequestContext(req));
  clearRefreshCookie(res);

  ApiResponse.success(res, null, 'Tài khoản đã được xóa.', 200);
};
