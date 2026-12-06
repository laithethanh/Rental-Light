import type { Request, Response } from 'express';
import type { z } from 'zod';
import { PERMISSION_CODES } from '../constants/rbac';
import * as contractService from '../services/contract.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  addOccupantSchema,
  cancelContractSchema,
  createContractSchema,
  createHandoverSchema,
  createRentChangeSchema,
  extendContractSchema,
  liquidateContractSchema,
  listContractsQuerySchema,
  moveOutOccupantSchema,
  terminateContractSchema,
  updateContractSchema,
  updateOccupantResidenceSchema,
  updateOccupantSchema,
  uploadSignedContractSchema,
} from '../validators/contract.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

const viewerOf = (req: Request): contractService.ContractViewer => {
  const auth = requireAuth(req);

  return { userId: auth.userId, permissions: req.rbac?.permissions ?? [] };
};

const hasPlatformContractAccess = (req: Request): boolean =>
  req.rbac?.permissions.some(
    (permission) =>
      permission.code === PERMISSION_CODES.CONTRACT_VIEW &&
      permission.scopeType === 'platform',
  ) ?? false;

export const createContract = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createContractSchema>;
  const contract = await contractService.createContract(
    auth.userId,
    numberParam(req, 'houseId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã lập hợp đồng.', 201);
};

export const listContracts = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as z.infer<typeof listContractsQuerySchema>;
  const result = await contractService.listContracts(
    auth.userId,
    hasPlatformContractAccess(req),
    query,
  );

  ApiResponse.paginated(
    res,
    result.items,
    result.page,
    result.limit,
    result.total,
    'Lấy danh sách hợp đồng thành công.',
  );
};

export const getContract = async (req: Request, res: Response): Promise<void> => {
  const contract = await contractService.getContractDetail(
    numberParam(req, 'contractId'),
    viewerOf(req),
  );

  ApiResponse.success(res, { contract }, 'Lấy thông tin hợp đồng thành công.', 200);
};

export const updateContract = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof updateContractSchema>;
  const contract = await contractService.updateContract(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã cập nhật hợp đồng.', 200);
};

export const sendForSignature = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const contract = await contractService.sendContractForSignature(
    auth.userId,
    numberParam(req, 'contractId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã gửi hợp đồng để ký.', 200);
};

export const uploadSigned = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof uploadSignedContractSchema>;
  const contract = await contractService.uploadSignedContract(
    auth.userId,
    numberParam(req, 'contractId'),
    body.contractPdfMediaId,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã tải lên bản hợp đồng đã ký.', 200);
};

export const activateContract = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const contract = await contractService.activateContract(
    auth.userId,
    numberParam(req, 'contractId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Hợp đồng đã có hiệu lực.', 200);
};

export const cancelContract = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof cancelContractSchema>;
  const contract = await contractService.cancelContract(
    auth.userId,
    numberParam(req, 'contractId'),
    body.terminationReason ?? null,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã hủy hợp đồng.', 200);
};

export const finishContract = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const contract = await contractService.finishContract(
    auth.userId,
    numberParam(req, 'contractId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã kết thúc hợp đồng.', 200);
};

export const terminateContract = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof terminateContractSchema>;
  const contract = await contractService.terminateContract(
    auth.userId,
    numberParam(req, 'contractId'),
    body.terminationReason ?? null,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã chấm dứt hợp đồng.', 200);
};

export const liquidateContract = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof liquidateContractSchema>;
  const contract = await contractService.liquidateContract(
    auth.userId,
    numberParam(req, 'contractId'),
    body.note ?? null,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã thanh lý hợp đồng.', 200);
};

export const extendContract = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof extendContractSchema>;
  const contract = await contractService.extendContract(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { contract }, 'Đã gia hạn hợp đồng.', 200);
};

export const listOccupants = async (req: Request, res: Response): Promise<void> => {
  const occupants = await contractService.listOccupants(
    numberParam(req, 'contractId'),
    viewerOf(req),
  );

  ApiResponse.success(res, { occupants }, 'Lấy danh sách người ở thành công.', 200);
};

export const addOccupant = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof addOccupantSchema>;
  const occupant = await contractService.addOccupant(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { occupant }, 'Đã thêm người ở.', 201);
};

export const updateOccupant = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof updateOccupantSchema>;
  const occupant = await contractService.updateOccupant(
    auth.userId,
    numberParam(req, 'contractId'),
    numberParam(req, 'occupantId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { occupant }, 'Đã cập nhật người ở.', 200);
};

export const moveOutOccupant = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof moveOutOccupantSchema>;
  const occupant = await contractService.moveOutOccupant(
    auth.userId,
    numberParam(req, 'contractId'),
    numberParam(req, 'occupantId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { occupant }, 'Đã ghi nhận người ở rời đi.', 200);
};

export const updateOccupantResidence = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof updateOccupantResidenceSchema>;
  const occupant = await contractService.updateOccupantResidence(
    auth.userId,
    numberParam(req, 'contractId'),
    numberParam(req, 'occupantId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { occupant }, 'Đã cập nhật tạm trú.', 200);
};

export const listRentChanges = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const rentChanges = await contractService.listRentChanges(
    numberParam(req, 'contractId'),
  );

  ApiResponse.success(res, { rentChanges }, 'Lấy lịch sử giá thuê thành công.', 200);
};

export const createRentChange = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createRentChangeSchema>;
  const rentChange = await contractService.createRentChange(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { rentChange }, 'Đã ghi nhận thay đổi giá thuê.', 201);
};

export const listHandovers = async (req: Request, res: Response): Promise<void> => {
  const handovers = await contractService.listHandovers(
    numberParam(req, 'contractId'),
  );

  ApiResponse.success(res, { handovers }, 'Lấy danh sách biên bản bàn giao thành công.', 200);
};

export const createHandover = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createHandoverSchema>;
  const handover = await contractService.createHandover(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { handover }, 'Đã lập biên bản bàn giao.', 201);
};

export const signHandover = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const handover = await contractService.signHandover(
    auth.userId,
    numberParam(req, 'handoverId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { handover }, 'Đã ký biên bản bàn giao.', 200);
};
