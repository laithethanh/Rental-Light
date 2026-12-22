import { Response } from 'express';

export class ApiResponse {
  // Trả về dữ liệu thành công thông thường (GET chi tiết, CREATE, UPDATE, DELETE)
  static success(
    res: Response, 
    data: any = null, 
    message: string = 'Thành công', 
    statusCode: number = 200
  ): void {
    res.status(statusCode).json({
      success: true,
      message,
      data,
    });
  }

  // Trả về dữ liệu dạng danh sách có phân trang (Pagination) - cực kỳ hay dùng cho bảng biểu
  static paginated(
    res: Response,
    data: any[],
    page: number,
    limit: number,
    total: number,
    message: string = 'Lấy danh sách thành công',
    extra: Record<string, unknown> = {}
  ): void {
    res.status(200).json({
      success: true,
      message,
      data,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / limit),
      },
      ...extra,
    });
  }
}