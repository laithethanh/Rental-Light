import type { Request, Response } from 'express';
import * as publicService from '../services/public.service';
import { ApiResponse } from '../utils/ApiResponse';
import type { PublicSearchQuery } from '../validators/public.validator';

const param = <T extends Record<string, string | number>>(req: Request): T =>
  req.params as unknown as T;

const viewerIdOf = (req: Request): number | undefined => req.auth?.userId;

export const searchHouses = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as PublicSearchQuery;
  const result = await publicService.searchHouses(query);
  ApiResponse.success(res, result, 'Lấy danh sách nhà thành công.', 200);
};

export const getHouseDetail = async (req: Request, res: Response): Promise<void> => {
  const { slug } = param<{ slug: string }>(req);
  const result = await publicService.getHouseDetail(
    slug,
    viewerIdOf(req),
    req.ip ?? '',
    req.get('user-agent') ?? '',
  );
  ApiResponse.success(res, result, 'Lấy thông tin nhà thành công.', 200);
};

export const getRoomDetail = async (req: Request, res: Response): Promise<void> => {
  const { roomId } = param<{ roomId: number }>(req);
  const result = await publicService.getRoomDetail(roomId, viewerIdOf(req));
  ApiResponse.success(res, result, 'Lấy thông tin phòng thành công.', 200);
};

export const listAmenities = async (_req: Request, res: Response): Promise<void> => {
  const result = await publicService.listAmenities();
  ApiResponse.success(res, result, 'Lấy danh sách tiện ích thành công.', 200);
};

export const listRegions = async (_req: Request, res: Response): Promise<void> => {
  const result = await publicService.listRegions();
  ApiResponse.success(res, result, 'Lấy danh mục địa bàn thành công.', 200);
};

export const getSitemap = async (_req: Request, res: Response): Promise<void> => {
  const result = await publicService.getSitemap();
  ApiResponse.success(res, result, 'Lấy sitemap thành công.', 200);
};
