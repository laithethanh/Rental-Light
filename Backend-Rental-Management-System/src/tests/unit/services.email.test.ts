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
      '[email:console] OTP for alice@example.com (300s): 123456',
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
      subject: 'Mã OTP đăng ký RMS',
    });
    expect(payload.text).toContain('123456');
    expect(payload.text).toContain('5 phut');
    expect(payload.html).toContain('123456');
    expect(payload.html).toContain('Xác thực đăng ký');
  });

  it('làm tròn số phút hiệu lực lên', async () => {
    const provider = new ResendEmailProvider(providerOptions);

    await provider.sendOtp('alice@example.com', '654321', 61);

    expect(sendMock.mock.calls[0][0].text).toContain('2 phut');
  });

  it('ném lỗi khi Resend trả về error', async () => {
    sendMock.mockResolvedValue({
      data: null,
      error: { name: 'validation_error', message: 'invalid from address' },
    });
    const provider = new ResendEmailProvider(providerOptions);

    await expect(provider.sendOtp('alice@example.com', '123456', 300)).rejects.toThrow(
      'Resend error validation_error: invalid from address',
    );
  });

  it('email service chọn provider console theo cấu hình', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const { sendOtpEmail } = await import('../../services/email/email.service.js');

    await sendOtpEmail('bob@example.com', '000000', 60);

    expect(infoSpy).toHaveBeenCalledWith(
      '[email:console] OTP for bob@example.com (60s): 000000',
    );
  });
});
