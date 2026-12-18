export const TURNSTILE_SITE_KEY = (
  import.meta.env.VITE_TURNSTILE_SITE_KEY ?? ""
).trim();

export const isTurnstileEnabled = TURNSTILE_SITE_KEY !== "";

export const TURNSTILE_REQUIRED_MESSAGE = "Vui lòng hoàn tất xác thực captcha.";
export const TURNSTILE_LOAD_ERROR_MESSAGE =
  "Không tải được captcha, vui lòng tải lại trang.";
