import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConsoleSmsProvider } from '../../services/sms/console-sms.provider';
import { SpeedSmsProvider } from '../../services/sms/speedsms.provider';

const providerOptions = {
  apiUrl: 'https://api.speedsms.test/index.php/',
  accessToken: 'access-token',
  sender: '',
  smsType: 4,
  appName: 'RMS',
};

const jsonResponse = (body: unknown, ok = true, status = 200): Response =>
  ({
    ok,
    status,
    json: async () => body,
  }) as unknown as Response;

describe('SMS providers', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(jsonResponse({ status: 'success' }));
    vi.stubGlobal('fetch', fetchMock);
  });

  it('provider console ghi log OTP', async () => {
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);

    await new ConsoleSmsProvider().sendOtp('+84901234567', '123456', 300);

    expect(infoSpy).toHaveBeenCalledWith(
      '[sms:console] OTP for +84901234567 [register] (300s): 123456',
    );
  });

  it('provider SpeedSMS gửi đúng payload và header', async () => {
    const provider = new SpeedSmsProvider(providerOptions);

    await provider.sendOtp('+84901234567', '123456', 300);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];

    expect(url).toBe('https://api.speedsms.test/index.php/sms/send');
    expect(init).toMatchObject({
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from('access-token:').toString('base64')}`,
        'Content-Type': 'application/json',
      },
    });

    const payload = JSON.parse(init.body as string);
    expect(payload).toEqual({
      to: ['0901234567'],
      content: 'Ma OTP dang ky tai khoan RMS la 123456. Ma co hieu luc 5 phut. Khong chia se ma nay voi bat ky ai.',
      sms_type: 4,
    });
  });

  it('gửi kèm sender khi được cấu hình', async () => {
    const provider = new SpeedSmsProvider({ ...providerOptions, sender: 'RMS' });

    await provider.sendOtp('+84901234567', '123456', 300);

    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toMatchObject({
      sender: 'RMS',
    });
  });

  it('báo lỗi khi không gọi được dịch vụ', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    const provider = new SpeedSmsProvider(providerOptions);

    await expect(provider.sendOtp('+84901234567', '123456', 300)).rejects.toThrow(
      'SpeedSMS request failed',
    );
  });

  it('báo lỗi khi HTTP không thành công', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, false, 500));
    const provider = new SpeedSmsProvider(providerOptions);

    await expect(provider.sendOtp('+84901234567', '123456', 300)).rejects.toThrow(
      'SpeedSMS returned HTTP 500',
    );
  });

  it('báo lỗi khi trạng thái không phải success', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockResolvedValue(
      jsonResponse({
        status: 'error',
        code: 'E1',
        message: 'otp 123456 leaked with access-token',
      }),
    );
    const provider = new SpeedSmsProvider(providerOptions);

    await expect(provider.sendOtp('+84901234567', '123456', 300)).rejects.toThrow(
      'SpeedSMS rejected the request',
    );

    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('provider_rejected');
    expect(logged).not.toContain('E1');
    expect(logged).not.toContain('123456');
    expect(logged).not.toContain('access-token');
    errorSpy.mockRestore();
  });

  it('dùng giá trị mặc định khi thiếu code/message', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: 'error' }));
    const provider = new SpeedSmsProvider(providerOptions);

    await expect(provider.sendOtp('+84901234567', '123456', 300)).rejects.toThrow(
      'SpeedSMS rejected the request',
    );
  });

  it('dùng timeout 10 giây khi gọi SpeedSMS', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    const provider = new SpeedSmsProvider(providerOptions);

    await provider.sendOtp('+84901234567', '123456', 300);

    expect(timeoutSpy).toHaveBeenCalledWith(10_000);
  });

  it('xử lý timeout/ngắt kết nối mà không lộ OTP hay access token', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fetchMock.mockRejectedValueOnce(
      new DOMException('failed with otp 123456 access-token', 'TimeoutError'),
    );
    const provider = new SpeedSmsProvider(providerOptions);

    let message = '';
    let caught: unknown;
    try {
      await provider.sendOtp('+84901234567', '123456', 300);
    } catch (error) {
      caught = error;
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message).toBe('SpeedSMS request failed');
    expect((caught as Error & { cause?: unknown }).cause).toBeUndefined();
    expect(message).not.toContain('123456');
    expect(message).not.toContain('access-token');
    expect(errorSpy.mock.calls.flat().join(' ')).not.toContain('123456');
    expect(errorSpy.mock.calls.flat().join(' ')).not.toContain('access-token');
  });

  it('báo lỗi an toàn khi SpeedSMS trả về JSON không hợp lệ', async () => {
    fetchMock.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    } as unknown as Response);
    const provider = new SpeedSmsProvider(providerOptions);

    await expect(provider.sendOtp('+84901234567', '123456', 300)).rejects.toThrow(
      'SpeedSMS returned invalid JSON',
    );
  });

  it('báo lỗi khi SpeedSMS trả về payload thiếu trường bắt buộc', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    const provider = new SpeedSmsProvider(providerOptions);

    await expect(provider.sendOtp('+84901234567', '123456', 300)).rejects.toThrow(
      'SpeedSMS returned an invalid response',
    );
  });

  it('sms service chọn provider console theo cấu hình', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const { sendOtpSms } = await import('../../services/sms/sms.service.js');

    await sendOtpSms('+84901234567', '000000', 60);

    expect(infoSpy).toHaveBeenCalledWith(
      '[sms:console] OTP for +84901234567 [register] (60s): 000000',
    );
  });

  it('uses the configured SpeedSMS provider for OTP delivery', async () => {
    vi.resetModules();
    vi.stubEnv('SMS_PROVIDER', 'speedsms');
    vi.stubEnv('SPEEDSMS_ACCESS_TOKEN', 'configured-speedsms-token');

    const { sendOtpSms } = await import('../../services/sms/sms.service.js');

    await sendOtpSms('+84901234567', '111111', 60);
    await sendOtpSms('+84907654321', '222222', 120);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.speedsms.vn/index.php/sms/send');
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      Authorization: `Basic ${Buffer.from('configured-speedsms-token:').toString('base64')}`,
    });
  });

  it('uses bank-account-change SMS copy instead of registration copy', async () => {
    const provider = new SpeedSmsProvider(providerOptions);

    await provider.sendOtp('+84901234567', '123456', 300, 'bank_account_change');

    const payload = JSON.parse(fetchMock.mock.calls[0][1].body as string) as {
      content: string;
    };
    expect(payload.content).toContain('thay doi tai khoan ngan hang nhan tien');
    expect(payload.content).not.toContain('dang ky');
  });
});
