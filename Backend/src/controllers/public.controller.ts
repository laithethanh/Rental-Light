import type { Request, Response } from 'express';
import * as publicService from '../services/public.service';
import { ApiResponse } from '../utils/ApiResponse';

export const getPublicSettings = async (_req: Request, res: Response): Promise<void> => {
  const result = await publicService.getPublicSettings();
  ApiResponse.success(res, result, 'Lấy cấu hình công khai thành công.', 200);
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
