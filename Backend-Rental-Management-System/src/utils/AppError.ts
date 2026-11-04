export class AppError extends Error {
  public readonly success: boolean = false;
  public readonly statusCode: number;
  // sau này thêm mã code lỗi vào nữa
  
  constructor(statusCode: number, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    Object.setPrototypeOf(this, AppError.prototype);
  }
}
