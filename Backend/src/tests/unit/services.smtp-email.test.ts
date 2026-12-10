import { beforeEach, describe, expect, it, vi } from 'vitest';

const { sendMailMock, createTransportMock } = vi.hoisted(() => ({
  sendMailMock: vi.fn(),
  createTransportMock: vi.fn(),
}));

vi.mock('nodemailer', () => {
  const transport = { sendMail: sendMailMock };
  const createTransport = (options: unknown) => {
    createTransportMock(options);
    return transport;
  };

  return { __esModule: true, default: { createTransport }, createTransport };
});

import { SmtpEmailProvider } from '../../services/email/smtp-email.provider';

const providerOptions = {
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  user: 'sender@example.com',
  pass: 'app-password',
  fromName: 'Rental Management',
  fromEmail: 'sender@example.com',
  appName: 'RMS',
};

describe('SMTP email provider', () => {
  beforeEach(() => {
    sendMailMock.mockReset();
    createTransportMock.mockReset();
    sendMailMock.mockResolvedValue({ accepted: ['alice@example.com'], rejected: [] });
  });

  it('dựng transporter với cấu hình SMTP', () => {
    new SmtpEmailProvider(providerOptions);

    expect(createTransportMock).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: 'sender@example.com', pass: 'app-password' },
      }),
    );
  });

  it('dựng đúng nội dung email OTP', async () => {
    const provider = new SmtpEmailProvider(providerOptions);

    await provider.sendOtp('alice@example.com', '123456', 300);

    expect(sendMailMock).toHaveBeenCalledOnce();
    const payload = sendMailMock.mock.calls[0][0];
    expect(payload).toMatchObject({
      from: 'Rental Management <sender@example.com>',
      to: 'alice@example.com',
      subject: 'Mã OTP đăng ký tài khoản - RMS',
    });
    expect(payload.text).toContain('123456');
    expect(payload.text).toContain('5 phut');
    expect(payload.html).toContain('123456');
  });

  it('gửi email thông báo thường', async () => {
    const provider = new SmtpEmailProvider(providerOptions);

    await provider.sendMessage('alice@example.com', 'Hello', 'Body text');

    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'alice@example.com',
        subject: 'Hello',
        text: 'Body text',
      }),
    );
  });

  it('ném lỗi chung và không lộ mật khẩu/OTP khi gửi thất bại', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    sendMailMock.mockRejectedValueOnce(
      new Error('auth failed for app-password and code 123456'),
    );
    const provider = new SmtpEmailProvider(providerOptions);

    let message = '';
    try {
      await provider.sendOtp('alice@example.com', '123456', 300);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toBe('SMTP email delivery failed');
    expect(message).not.toContain('app-password');
    expect(message).not.toContain('123456');
    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('request_error');
    expect(logged).not.toContain('app-password');
    expect(logged).not.toContain('123456');
    errorSpy.mockRestore();
  });

  it('báo lỗi khi máy chủ SMTP từ chối người nhận', async () => {
    sendMailMock.mockResolvedValueOnce({ accepted: [], rejected: ['alice@example.com'] });
    const provider = new SmtpEmailProvider(providerOptions);

    await expect(provider.sendOtp('alice@example.com', '123456', 300)).rejects.toThrow(
      'SMTP email delivery failed',
    );
  });

  it('email service chọn provider smtp theo cấu hình', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    vi.stubEnv('EMAIL_PROVIDER', 'smtp');
    vi.stubEnv('SMTP_USER', 'sender@example.com');
    vi.stubEnv('SMTP_PASS', 'app-password');
    vi.stubEnv('MAIL_FROM_EMAIL', 'sender@example.com');
    sendMailMock.mockResolvedValue({ accepted: ['bob@example.com'], rejected: [] });

    const { sendOtpEmail } = await import('../../services/email/email.service.js');

    await sendOtpEmail('bob@example.com', '111111', 60);

    expect(sendMailMock).toHaveBeenCalledOnce();
  });
});
