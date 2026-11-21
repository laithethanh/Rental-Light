import { describe, expect, it, vi } from 'vitest';
import type { Response } from 'express';
import { ApiResponse } from '../../utils/ApiResponse';

const createResponse = () => {
  const response = {
    status: vi.fn(),
    json: vi.fn(),
  };
  response.status.mockReturnValue(response);
  return response as unknown as Response & {
    status: ReturnType<typeof vi.fn>;
    json: ReturnType<typeof vi.fn>;
  };
};

describe('ApiResponse', () => {
  it('trả về cấu trúc thành công mặc định', () => {
    const res = createResponse();

    ApiResponse.success(res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Thành công',
      data: null,
    });
  });

  it('cho phép tùy chỉnh dữ liệu, message và status', () => {
    const res = createResponse();

    ApiResponse.success(res, { id: 1 }, 'Đã tạo', 201);

    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Đã tạo',
      data: { id: 1 },
    });
  });

  it('tính tổng số trang khi phân trang', () => {
    const res = createResponse();

    ApiResponse.paginated(res, [{ id: 1 }], 2, 10, 25);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      message: 'Lấy danh sách thành công',
      data: [{ id: 1 }],
      pagination: {
        page: 2,
        limit: 10,
        total: 25,
        totalPages: 3,
      },
    });
  });

  it('làm tròn tổng số trang khi chia hết', () => {
    const res = createResponse();

    ApiResponse.paginated(res, [], 1, 5, 10, 'Danh sách');

    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Danh sách',
        pagination: { page: 1, limit: 5, total: 10, totalPages: 2 },
      }),
    );
  });
});
