import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sendMock, constructorMock } = vi.hoisted(() => ({
  sendMock: vi.fn(),
  constructorMock: vi.fn(),
}));

vi.mock('resend', () => ({
  Resend: class {
    public readonly emails = { send: sendMock };

    constructor(apiKey: string) {
      constructorMock(apiKey);
    }
  },
}));

import { ConsoleEmailProvider } from '../../services/email/console-email.provider';
import { ResendEmailProvider } from '../../services/email/resend-email.provider';

const providerOptions = {
  apiKey: 'resend-key',
  fromName: 'Rental Management',
  fromEmail: 'no-reply@example.com',
  appName: 'RMS',
};

describe('Email providers', () => {
  beforeEach(() => {
    sendMock.mockReset();
    constructorMock.mockReset();
    sendMock.mockResolvedValue({ data: { id: 'email-1' }, error: null });
  });

  it('provider console ghi log OTP', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    await new ConsoleEmailProvider().sendOtp('alice@example.com', '123456', 300);

    expect(infoSpy).toHaveBeenCalledWith(
      '[email:console] OTP for alice@example.com [register] (300s): 123456',
    );
  });

  it('provider Resend dựng đúng nội dung email', async () => {
    const provider = new ResendEmailProvider(providerOptions);

    await provider.sendOtp('alice@example.com', '123456', 300);

    expect(constructorMock).toHaveBeenCalledWith('resend-key');
    expect(sendMock).toHaveBeenCalledOnce();

    const payload = sendMock.mock.calls[0][0];
    expect(payload).toMatchObject({
      from: 'Rental Management <no-reply@example.com>',
      to: 'alice@example.com',
      subject: 'Mã OTP đăng ký tài khoản - RMS',
    });
    expect(payload.text).toContain('123456');
    expect(payload.text).toContain('5 phut');
    expect(payload.html).toContain('123456');
    expect(payload.html).toContain('Xác thực đăng ký tài khoản');
  });

  it('làm tròn số phút hiệu lực lên', async () => {
    const provider = new ResendEmailProvider(providerOptions);

    await provider.sendOtp('alice@example.com', '654321', 61);

    expect(sendMock.mock.calls[0][0].text).toContain('2 phut');
  });

  it('không đưa nội dung lỗi từ Resend vào exception', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendMock.mockResolvedValue({
      data: null,
      error: {
        name: 'validation_error',
        message: 'invalid from address with key resend-key and code 123456',
      },
    });
    const provider = new ResendEmailProvider(providerOptions);

    let message = '';
    try {
      await provider.sendOtp('alice@example.com', '123456', 300);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toBe('Resend email delivery failed');
    expect(message).not.toContain('validation_error');
    expect(message).not.toContain('invalid from address');
    expect(message).not.toContain('resend-key');
    expect(message).not.toContain('123456');
    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('provider_rejected');
    expect(logged).not.toContain('validation_error');
    expect(logged).not.toContain('invalid from address');
    expect(logged).not.toContain('resend-key');
    expect(logged).not.toContain('123456');
    errorSpy.mockRestore();
  });

  it('không lộ khóa API hoặc OTP khi Resend ném ngoại lệ', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    sendMock.mockRejectedValueOnce(
      new Error('request failed with key resend-key and code 123456'),
    );
    const provider = new ResendEmailProvider(providerOptions);

    let message = '';
    try {
      await provider.sendOtp('alice@example.com', '123456', 300);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toBe('Resend email delivery failed');
    expect(message).not.toContain('resend-key');
    expect(message).not.toContain('123456');
    expect([...errorSpy.mock.calls, ...infoSpy.mock.calls].flat().join(' ')).not.toContain(
      'resend-key',
    );
    expect([...errorSpy.mock.calls, ...infoSpy.mock.calls].flat().join(' ')).not.toContain(
      '123456',
    );
  });

  it('báo lỗi khi Resend trả về response không đúng định dạng', async () => {
    sendMock.mockResolvedValueOnce({});
    const provider = new ResendEmailProvider(providerOptions);

    await expect(provider.sendOtp('alice@example.com', '123456', 300)).rejects.toThrow(
      'Resend returned an invalid response',
    );
  });

  it('báo lỗi khi Resend trả về data sai cấu trúc', async () => {
    sendMock.mockResolvedValueOnce({ data: { unexpected: true }, error: null });
    const provider = new ResendEmailProvider(providerOptions);

    await expect(provider.sendOtp('alice@example.com', '123456', 300)).rejects.toThrow(
      'Resend returned an invalid response',
    );
  });

  it('email service chọn provider console theo cấu hình', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const { sendOtpEmail } = await import('../../services/email/email.service.js');

    await sendOtpEmail('bob@example.com', '000000', 60);

    expect(infoSpy).toHaveBeenCalledWith(
      '[email:console] OTP for bob@example.com [register] (60s): 000000',
    );
  });

  it('uses the configured Resend provider and reuses it across sends', async () => {
    vi.resetModules();
    vi.stubEnv('EMAIL_PROVIDER', 'resend');
    vi.stubEnv('RESEND_API_KEY', 'configured-resend-key');
    vi.stubEnv('MAIL_FROM_EMAIL', 'no-reply@example.com');

    const { sendOtpEmail } = await import('../../services/email/email.service.js');

    await sendOtpEmail('bob@example.com', '111111', 60);
    await sendOtpEmail('alice@example.com', '222222', 120);

    expect(constructorMock).toHaveBeenCalledOnce();
    expect(constructorMock).toHaveBeenCalledWith('configured-resend-key');
    expect(sendMock).toHaveBeenCalledTimes(2);
  });

  it('uses bank-account-change copy instead of registration copy', async () => {
    const provider = new ResendEmailProvider(providerOptions);

    await provider.sendOtp('alice@example.com', '123456', 300, 'bank_account_change');

    const payload = sendMock.mock.calls[0][0];
    expect(payload.subject).toContain('thay đổi tài khoản ngân hàng nhận tiền');
    expect(payload.text).toContain('thay đổi tài khoản ngân hàng nhận tiền');
    expect(payload.html).toContain('Xác thực thay đổi tài khoản ngân hàng');
    expect(payload.text).not.toContain('đăng ký');
  });
});
