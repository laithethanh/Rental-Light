import { describe, expect, it, vi } from 'vitest';

const TURNSTILE_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const loadTurnstile = async (overrides: Record<string, string> = {}) => {
  vi.resetModules();
  vi.unstubAllEnvs();

  const values: Record<string, string> = {
    TURNSTILE_ENABLED: 'true',
    TURNSTILE_SECRET_KEY: 'turnstile-secret',
    TURNSTILE_EXPECTED_HOSTNAME: 'app.example.com',
    ...overrides,
  };

  for (const [key, value] of Object.entries(values)) {
    vi.stubEnv(key, value);
  }

  return import('../../services/turnstile.service.js');
};

const jsonResponse = (body: unknown, ok = true): Response =>
  ({
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  }) as unknown as Response;

describe('Turnstile service', () => {
  it('bỏ qua kiểm tra khi tính năng tắt', async () => {
    vi.resetModules();
    vi.unstubAllEnvs();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const { verifyTurnstileToken } = await import('../../services/turnstile.service.js');

    await expect(verifyTurnstileToken('')).resolves.toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('yêu cầu token khi tính năng bật', async () => {
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('')).rejects.toMatchObject({
      code: 'CAPTCHA_REQUIRED',
    });
  });

  it('xác thực thành công và gửi đúng tham số', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, hostname: 'app.example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await verifyTurnstileToken('captcha-token', '203.0.113.5');

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(TURNSTILE_URL);
    expect(init).toMatchObject({ method: 'POST' });

    const body = init.body as URLSearchParams;
    expect(body.get('secret')).toBe('turnstile-secret');
    expect(body.get('response')).toBe('captcha-token');
    expect(body.get('remoteip')).toBe('203.0.113.5');
  });

  it('không gửi remoteip khi không truyền', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, hostname: 'app.example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await verifyTurnstileToken('captcha-token');

    const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
    expect(body.has('remoteip')).toBe(false);
  });

  it('báo lỗi khi gọi dịch vụ thất bại', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchMock = vi.fn().mockRejectedValue(new Error('network down'));
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
      details: undefined,
    });
  });

  it('báo lỗi khi HTTP không thành công', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({}, false));
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });
  });

  it('báo lỗi kèm error-codes khi xác thực thất bại', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: false, 'error-codes': ['invalid-input-response'] }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });

    expect(warnSpy).toHaveBeenCalledOnce();
    const logged = warnSpy.mock.calls.flat().join(' ');
    expect(logged).toContain('turnstile_verification_failed');
    expect(logged).not.toContain('invalid-input-response');
    warnSpy.mockRestore();
  });

  it('báo lỗi khi hostname không khớp', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, hostname: 'evil.example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });
  });

  it('chấp nhận hostname nằm trong danh sách được cấu hình', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, hostname: 'admin.example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile({
      TURNSTILE_EXPECTED_HOSTNAME: 'app.example.com, admin.example.com',
    });

    await expect(verifyTurnstileToken('captcha-token')).resolves.toBeUndefined();
  });

  it('bỏ qua kiểm tra hostname khi không cấu hình', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, hostname: 'anything.example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile({
      TURNSTILE_EXPECTED_HOSTNAME: '',
    });

    await expect(verifyTurnstileToken('captcha-token')).resolves.toBeUndefined();
  });

  it('dùng timeout 5 giây khi gọi siteverify', async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, 'timeout');
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({ success: true, hostname: 'app.example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await verifyTurnstileToken('captcha-token');

    expect(timeoutSpy).toHaveBeenCalledWith(5_000);
  });

  it('xử lý timeout/ngắt kết nối thành CAPTCHA_FAILED', async () => {
    const fetchMock = vi.fn().mockRejectedValue(
      new DOMException('The operation was aborted due to timeout', 'TimeoutError'),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });
  });

  it('báo lỗi an toàn khi siteverify trả về JSON không hợp lệ', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    } as unknown as Response);
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });
  });

  it('báo lỗi khi siteverify trả về payload không đúng định dạng', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(null));
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });
  });

  it('không ghi secret hay token vào log khi siteverify lỗi', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const fetchMock = vi.fn().mockRejectedValue(
      new Error('failed for response=captcha-token secret=turnstile-secret'),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { verifyTurnstileToken } = await loadTurnstile();

    await expect(verifyTurnstileToken('captcha-token')).rejects.toMatchObject({
      code: 'CAPTCHA_FAILED',
    });

    const logged = errorSpy.mock.calls.flat().join(' ');
    expect(logged).not.toContain('captcha-token');
    expect(logged).not.toContain('turnstile-secret');
  });
});
