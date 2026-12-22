import type { Request, Response } from 'express';
import * as paymentService from '../services/payment.service';
import * as contractService from '../services/contract.service';
import * as depositService from '../services/deposit.service';
import * as settlementService from '../services/settlement.service';
import * as maintenanceService from '../services/maintenance.service';
import * as billService from '../services/bill.service';
import { ApiResponse } from '../utils/ApiResponse';
import type {
  ListAdminBillsQuery,
  ListAdminContractsQuery,
  ListAdminDepositsQuery,
  ListAdminMaintenanceQuery,
  ListAdminPaymentsQuery,
  ListAdminSettlementsQuery,
} from '../validators/adminOperations.validator';

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

const sendPage = <T>(
  res: Response,
  result: { items: T[]; page: number; limit: number; total: number },
  message: string,
): void => {
  ApiResponse.paginated(
    res,
    result.items,
    result.page,
    result.limit,
    result.total,
    message,
  );
};

export const listAdminPayments = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminPaymentsQuery;
  const result = await paymentService.listAdminPayments(query);
  sendPage(res, result, 'Lấy danh sách giao dịch thanh toán thành công.');
};

export const getAdminPaymentDetail = async (req: Request, res: Response): Promise<void> => {
  const payment = await paymentService.getAdminPaymentDetail(numberParam(req, 'paymentId'));
  ApiResponse.success(res, { payment }, 'Lấy chi tiết giao dịch thanh toán thành công.', 200);
};

export const listAdminContracts = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminContractsQuery;
  const result = await contractService.listContracts(0, true, query);
  sendPage(res, result, 'Lấy danh sách hợp đồng thành công.');
};

export const getAdminContractDetail = async (req: Request, res: Response): Promise<void> => {
  const contract = await contractService.getContractDetail(numberParam(req, 'contractId'));
  ApiResponse.success(res, { contract }, 'Lấy chi tiết hợp đồng thành công.', 200);
};

export const listAdminDeposits = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminDepositsQuery;
  const result = await depositService.listAdminDeposits(query);
  sendPage(res, result, 'Lấy danh sách tiền cọc thành công.');
};

export const getAdminDepositDetail = async (req: Request, res: Response): Promise<void> => {
  const deposit = await depositService.getDepositDetail(numberParam(req, 'depositId'));
  ApiResponse.success(res, { deposit }, 'Lấy chi tiết tiền cọc thành công.', 200);
};

export const listAdminSettlements = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminSettlementsQuery;
  const result = await settlementService.listAdminSettlements(query);
  sendPage(res, result, 'Lấy danh sách quyết toán thành công.');
};

export const getAdminSettlementDetail = async (req: Request, res: Response): Promise<void> => {
  const settlement = await settlementService.getAdminSettlementDetail(
    numberParam(req, 'settlementId'),
  );
  ApiResponse.success(res, { settlement }, 'Lấy chi tiết quyết toán thành công.', 200);
};

export const listAdminMaintenance = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminMaintenanceQuery;
  const result = await maintenanceService.listAdminMaintenanceRequests(query);
  sendPage(res, result, 'Lấy danh sách yêu cầu bảo trì thành công.');
};

export const getAdminMaintenanceDetail = async (req: Request, res: Response): Promise<void> => {
  const maintenanceRequest = await maintenanceService.getMaintenanceRequest(
    numberParam(req, 'requestId'),
  );
  ApiResponse.success(res, { maintenanceRequest }, 'Lấy chi tiết yêu cầu bảo trì thành công.', 200);
};

export const listAdminBills = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminBillsQuery;
  const result = await billService.listAdminBills(query);
  sendPage(res, result, 'Lấy danh sách hóa đơn thành công.');
};

export const getAdminBillDetail = async (req: Request, res: Response): Promise<void> => {
  const result = await billService.getBill(numberParam(req, 'billId'));
  ApiResponse.success(res, result, 'Lấy chi tiết hóa đơn thành công.', 200);
};
