import type { Request, Response } from 'express';
import * as propertyService from '../services/property.service';
import * as staffService from '../services/staff.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type { UserAccessSnapshot } from '../types/rbac';
import type {
  CreateHouseInput,
  CreateRoomAssetInput,
  CreateRoomInput,
  CreateServiceInput,
  CreateServicePriceInput,
  ListHousesQuery,
  ListRoomsQuery,
  ListServicesQuery,
  UpdateHouseInput,
  UpdateHousePaymentSettingsInput,
  UpdateImageInput,
  UpdateRoomAssetInput,
  UpdateRoomInput,
  UpdateRoomStatusInput,
  UpdateServiceInput,
  ReplaceRoomServicesInput,
} from '../validators/property.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

const param = <T extends Record<string, number>>(req: Request): T => req.params as unknown as T;

export const listHouses = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as ListHousesQuery;
  const result = await propertyService.listLandlordHousesForActor(auth.userId, query);
  ApiResponse.paginated(res, result.houses, query.page, query.limit, result.total, 'Lấy danh sách nhà thành công.');
};

export const createHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const house = await propertyService.createHouse(auth.userId, req.body as CreateHouseInput, getRequestContext(req));
  ApiResponse.success(res, { house }, 'Tạo nhà thành công.', 201);
};

export const getHouse = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const data = await propertyService.getHouseDetail(houseId);
  ApiResponse.success(res, data, 'Lấy thông tin nhà thành công.', 200);
};

export const updateHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.updateHouse(auth.userId, houseId, req.body as UpdateHouseInput, getRequestContext(req));
  ApiResponse.success(res, { house }, 'Cập nhật nhà thành công.', 200);
};

export const updateHousePaymentSettings = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.updateHousePaymentSettings(
    auth.userId,
    houseId,
    req.body as UpdateHousePaymentSettingsInput,
    getRequestContext(req),
  );
  ApiResponse.success(res, { house }, 'Cập nhật cấu hình thanh toán nhà thành công.', 200);
};

export const deleteHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  await propertyService.deleteHouse(auth.userId, houseId, getRequestContext(req));
  res.status(204).end();
};

export const submitHouseForReview = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.submitHouseForReview(auth.userId, houseId, getRequestContext(req));
  ApiResponse.success(res, { house }, 'Đã gửi nhà chờ duyệt.', 200);
};

export const setHouseVisibility = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const { visibility } = req.body as { visibility: 'published' | 'hidden' };
  const house = await propertyService.setHouseVisibility(auth.userId, houseId, visibility, getRequestContext(req));
  ApiResponse.success(res, { house }, 'Cập nhật trạng thái hiển thị nhà thành công.', 200);
};

export const hideHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.setHouseVisibility(auth.userId, houseId, 'hidden', getRequestContext(req));
  ApiResponse.success(res, { house }, 'Đã ẩn nhà.', 200);
};

export const unhideHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.setHouseVisibility(auth.userId, houseId, 'published', getRequestContext(req));
  ApiResponse.success(res, { house }, 'Đã hiển thị lại nhà.', 200);
};

export const listPendingHousesForReview = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListHousesQuery;
  const result = await propertyService.listPendingHousesForReview(query);
  ApiResponse.paginated(res, result.houses, query.page, query.limit, result.total, 'Lấy danh sách nhà chờ duyệt thành công.');
};

export const listAllHousesForAdmin = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListHousesQuery;
  const result = await propertyService.listAllHousesForAdmin(query);
  ApiResponse.paginated(res, result.houses, query.page, query.limit, result.total, 'Lấy danh sách nhà thành công.');
};

export const reviewHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const payload = req.body as { decision: 'approve' | 'reject'; rejectReason?: string | null };
  const house = await propertyService.reviewHouse(auth.userId, houseId, payload, getRequestContext(req));
  ApiResponse.success(res, { house }, payload.decision === 'approve' ? 'Đã duyệt nhà.' : 'Đã từ chối nhà.', 200);
};

export const approveHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.reviewHouse(
    auth.userId,
    houseId,
    { decision: 'approve' },
    getRequestContext(req),
  );
  ApiResponse.success(res, { house }, 'Đã duyệt nhà.', 200);
};

export const rejectHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const { rejectReason } = req.body as { rejectReason: string };
  const house = await propertyService.reviewHouse(
    auth.userId,
    houseId,
    { decision: 'reject', rejectReason },
    getRequestContext(req),
  );
  ApiResponse.success(res, { house }, 'Đã từ chối nhà.', 200);
};

export const adminHideHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const { reason } = req.body as { reason?: string | null };
  const house = await propertyService.hideHouseByAdmin(
    auth.userId,
    houseId,
    reason?.trim() ? reason.trim() : null,
    getRequestContext(req),
  );
  ApiResponse.success(res, { house }, 'Đã ẩn nhà.', 200);
};

export const adminRestoreHouse = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const house = await propertyService.restoreHouseByAdmin(auth.userId, houseId, getRequestContext(req));
  ApiResponse.success(res, { house }, 'Đã bỏ ẩn nhà.', 200);
};

export const addHouseImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const image = await propertyService.addHouseImage(auth.userId, houseId, req.body as { mediaId: number; isPrimary: boolean; sortOrder: number });
  ApiResponse.success(res, { image }, 'Thêm ảnh nhà thành công.', 201);
};

export const setHousePrimaryImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId, imageId } = param<{ houseId: number; imageId: number }>(req);
  await propertyService.setHousePrimaryImage(houseId, imageId, auth.userId);
  ApiResponse.success(res, null, 'Đã đặt ảnh đại diện cho nhà.', 200);
};

export const updateHouseImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId, imageId } = param<{ houseId: number; imageId: number }>(req);
  const image = await propertyService.updateHouseImage(houseId, imageId, req.body as UpdateImageInput, auth.userId);
  ApiResponse.success(res, { image }, 'Cập nhật ảnh nhà thành công.', 200);
};

export const deleteHouseImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId, imageId } = param<{ houseId: number; imageId: number }>(req);
  await propertyService.removeHouseImage(houseId, imageId, auth.userId);
  res.status(204).end();
};

export const listRooms = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const query = req.validatedQuery as ListRoomsQuery;
  const result = await propertyService.listHouseRooms(houseId, query);
  ApiResponse.paginated(res, result.rows, query.page, query.limit, result.total, 'Lấy danh sách phòng thành công.');
};

export const createRoom = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const room = await propertyService.createRoom(auth.userId, houseId, req.body as CreateRoomInput, getRequestContext(req));
  ApiResponse.success(res, { room }, 'Tạo phòng thành công.', 201);
};

export const getRoom = async (req: Request, res: Response): Promise<void> => {
  const { roomId } = param<{ roomId: number }>(req);
  const data = await propertyService.getRoomDetail(roomId);
  ApiResponse.success(res, data, 'Lấy thông tin phòng thành công.', 200);
};

export const updateRoom = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  const room = await propertyService.updateRoom(auth.userId, roomId, req.body as UpdateRoomInput, getRequestContext(req));
  ApiResponse.success(res, { room }, 'Cập nhật phòng thành công.', 200);
};

export const updateRoomStatus = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  const room = await propertyService.updateRoomStatus(auth.userId, roomId, req.body as UpdateRoomStatusInput, getRequestContext(req));
  ApiResponse.success(res, { room }, 'Cập nhật trạng thái phòng thành công.', 200);
};

export const deleteRoom = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  await propertyService.deleteRoom(auth.userId, roomId, getRequestContext(req));
  res.status(204).end();
};

export const addRoomImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  const images = await propertyService.addRoomImage(auth.userId, roomId, req.body as { mediaId: number; isPrimary: boolean; sortOrder: number });
  ApiResponse.success(res, { images }, 'Thêm ảnh phòng thành công.', 201);
};

export const setRoomPrimaryImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId, imageId } = param<{ roomId: number; imageId: number }>(req);
  await propertyService.setRoomPrimaryImage(roomId, imageId, auth.userId);
  ApiResponse.success(res, null, 'Đã đặt ảnh đại diện cho phòng.', 200);
};

export const updateRoomImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId, imageId } = param<{ roomId: number; imageId: number }>(req);
  const image = await propertyService.updateRoomImage(roomId, imageId, req.body as UpdateImageInput, auth.userId);
  ApiResponse.success(res, { image }, 'Cập nhật ảnh phòng thành công.', 200);
};

export const deleteRoomImage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId, imageId } = param<{ roomId: number; imageId: number }>(req);
  await propertyService.removeRoomImage(roomId, imageId, auth.userId);
  res.status(204).end();
};

export const replaceRoomAmenities = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  const { amenityIds } = req.body as { amenityIds: number[] };
  const amenities = await propertyService.replaceRoomAmenities(roomId, amenityIds, auth.userId);
  ApiResponse.success(res, { amenities }, 'Cập nhật tiện ích phòng thành công.', 200);
};

export const listHouseAmenities = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const query = req.validatedQuery as import('../validators/property.validator').ListAmenitiesQuery;
  const result = await propertyService.listHouseAmenities(houseId, query);
  ApiResponse.paginated(res, result.amenities, query.page, query.limit, result.total, 'Lấy danh sách tiện ích thành công.');
};

export const listRoomAssets = async (req: Request, res: Response): Promise<void> => {
  const { roomId } = param<{ roomId: number }>(req);
  const assets = await propertyService.listRoomAssets(roomId);
  ApiResponse.success(res, { assets }, 'Lấy danh sách tài sản phòng thành công.', 200);
};

export const createRoomAsset = async (req: Request, res: Response): Promise<void> => {
  const { roomId } = param<{ roomId: number }>(req);
  const asset = await propertyService.createRoomAsset(roomId, req.body as CreateRoomAssetInput);
  ApiResponse.success(res, { asset }, 'Thêm tài sản phòng thành công.', 201);
};

export const updateRoomAsset = async (req: Request, res: Response): Promise<void> => {
  const { roomId, assetId } = param<{ roomId: number; assetId: number }>(req);
  const asset = await propertyService.updateRoomAsset(roomId, assetId, req.body as UpdateRoomAssetInput);
  ApiResponse.success(res, { asset }, 'Cập nhật tài sản phòng thành công.', 200);
};

export const deleteRoomAsset = async (req: Request, res: Response): Promise<void> => {
  const { roomId, assetId } = param<{ roomId: number; assetId: number }>(req);
  await propertyService.deleteRoomAsset(roomId, assetId);
  res.status(204).end();
};

export const listRoomServices = async (req: Request, res: Response): Promise<void> => {
  const { roomId } = param<{ roomId: number }>(req);
  const services = await propertyService.listRoomServices(roomId);
  ApiResponse.success(res, { services }, 'Lấy dịch vụ áp dụng cho phòng thành công.', 200);
};

export const replaceRoomServices = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  const services = await propertyService.replaceRoomServices(
    auth.userId,
    roomId,
    req.body as ReplaceRoomServicesInput,
    getRequestContext(req),
  );
  ApiResponse.success(res, { services }, 'Cập nhật danh sách dịch vụ của phòng thành công.', 200);
};

export const assignRoomService = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId } = param<{ roomId: number }>(req);
  const service = await propertyService.assignRoomService(roomId, req.body as { serviceId: number; quantity: string; customPrice?: string | null }, auth.userId);
  ApiResponse.success(res, { service }, 'Gán dịch vụ cho phòng thành công.', 201);
};

export const updateAssignedRoomService = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId, serviceId } = param<{ roomId: number; serviceId: number }>(req);
  const service = await propertyService.updateAssignedRoomService(roomId, serviceId, req.body as { quantity?: string; customPrice?: string | null }, auth.userId);
  ApiResponse.success(res, { service }, 'Cập nhật dịch vụ phòng thành công.', 200);
};

export const removeAssignedRoomService = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { roomId, serviceId } = param<{ roomId: number; serviceId: number }>(req);
  await propertyService.removeAssignedRoomService(roomId, serviceId, auth.userId);
  res.status(204).end();
};

export const listServices = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const query = req.validatedQuery as ListServicesQuery;
  const result = await propertyService.listHouseServices(houseId, query);
  ApiResponse.paginated(res, result.rows, query.page, query.limit, result.total, 'Lấy danh sách dịch vụ thành công.');
};

export const createService = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const service = await propertyService.createHouseService(auth.userId, houseId, req.body as CreateServiceInput, getRequestContext(req));
  ApiResponse.success(res, { service }, 'Tạo dịch vụ thành công.', 201);
};

export const getService = async (req: Request, res: Response): Promise<void> => {
  const { serviceId } = param<{ serviceId: number }>(req);
  const service = await propertyService.getHouseService(serviceId);
  ApiResponse.success(res, { service }, 'Lấy thông tin dịch vụ thành công.', 200);
};

export const updateService = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { serviceId } = param<{ serviceId: number }>(req);
  const service = await propertyService.updateHouseService(auth.userId, serviceId, req.body as UpdateServiceInput, getRequestContext(req));
  ApiResponse.success(res, { service }, 'Cập nhật dịch vụ thành công.', 200);
};

export const deleteService = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { serviceId } = param<{ serviceId: number }>(req);
  await propertyService.deactivateHouseService(auth.userId, serviceId, getRequestContext(req));
  res.status(204).end();
};

export const listServicePriceHistory = async (req: Request, res: Response): Promise<void> => {
  const { serviceId } = param<{ serviceId: number }>(req);
  const history = await propertyService.listServicePriceHistory(serviceId);
  ApiResponse.success(res, { history }, 'Lấy lịch sử giá dịch vụ thành công.', 200);
};

export const addServicePrice = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { serviceId } = param<{ serviceId: number }>(req);
  const service = await propertyService.addServicePrice(auth.userId, serviceId, req.body as CreateServicePriceInput, getRequestContext(req));
  ApiResponse.success(res, { service }, 'Thêm lịch sử giá dịch vụ thành công.', 201);
};

export const listAssignableStaffRoles = async (_req: Request, res: Response): Promise<void> => {
  const roles = await staffService.getAssignableStaffRoles();
  ApiResponse.success(res, { roles }, 'Lấy danh sách vai trò nhân viên thành công.', 200);
};

export const listHouseStaff = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const query = req.validatedQuery as import('../validators/property.validator').ListStaffQuery;
  const result = await staffService.listStaffForHouse(houseId, query);
  ApiResponse.paginated(res, result.staff, query.page, query.limit, result.total, 'Lấy danh sách nhân viên thành công.');
};

export const assignHouseStaff = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const access = req.rbac;
  if (access === undefined) throw appError('UNAUTHENTICATED');
  const assignment = await staffService.addStaffToHouse(access as UserAccessSnapshot, houseId, req.body as import('../validators/property.validator').AssignStaffInput, getRequestContext(req));
  ApiResponse.success(res, { assignment }, 'Phân công nhân viên thành công.', 201);
};

export const updateHouseStaffAssignment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId, userId, assignmentId } = param<{ houseId: number; userId: number; assignmentId: number }>(req);
  const { expiresAt } = req.body as { expiresAt: Date | null };
  const assignment = await staffService.updateStaffAssignment(auth.userId, houseId, userId, assignmentId, expiresAt, getRequestContext(req));
  ApiResponse.success(res, { assignment }, 'Cập nhật phân công nhân viên thành công.', 200);
};

export const revokeHouseStaffAssignment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId, assignmentId } = param<{ houseId: number; assignmentId: number }>(req);
  const assignment = await staffService.removeStaffFromHouse(auth.userId, houseId, assignmentId, getRequestContext(req));
  ApiResponse.success(res, { assignment }, 'Đã gỡ phân công nhân viên.', 200);
};

export const revokeHouseStaffAssignmentById = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId, userRoleId } = param<{ houseId: number; userRoleId: number }>(req);
  const assignment = await staffService.removeStaffFromHouse(auth.userId, houseId, userRoleId, getRequestContext(req));
  ApiResponse.success(res, { assignment }, 'Đã gỡ phân công nhân viên.', 200);
};

