import type { OtpPurpose } from '../models/auth.models';

interface OtpPurposeCopy {
  smsLabel: string;
  emailSubject: string;
  emailHeading: string;
  emailDescription: string;
}

const PURPOSE_COPY: Record<OtpPurpose, OtpPurposeCopy> = {
  register: {
    smsLabel: 'dang ky tai khoan',
    emailSubject: 'Mã OTP đăng ký tài khoản',
    emailHeading: 'Xác thực đăng ký tài khoản',
    emailDescription: 'Bạn đang thực hiện đăng ký tài khoản.',
  },
  login: {
    smsLabel: 'dang nhap',
    emailSubject: 'Mã OTP đăng nhập',
    emailHeading: 'Xác thực đăng nhập',
    emailDescription: 'Bạn đang thực hiện đăng nhập vào tài khoản.',
  },
  reset_password: {
    smsLabel: 'dat lai mat khau',
    emailSubject: 'Mã OTP đặt lại mật khẩu',
    emailHeading: 'Xác thực đặt lại mật khẩu',
    emailDescription: 'Bạn đang yêu cầu đặt lại mật khẩu tài khoản.',
  },
  change_phone: {
    smsLabel: 'thay doi so dien thoai',
    emailSubject: 'Mã OTP thay đổi số điện thoại',
    emailHeading: 'Xác thực thay đổi số điện thoại',
    emailDescription: 'Bạn đang yêu cầu thay đổi số điện thoại liên kết với tài khoản.',
  },
  change_email: {
    smsLabel: 'thay doi dia chi email',
    emailSubject: 'Mã OTP thay đổi email',
    emailHeading: 'Xác thực thay đổi email',
    emailDescription: 'Bạn đang yêu cầu thay đổi địa chỉ email liên kết với tài khoản.',
  },
  verify_phone: {
    smsLabel: 'xac thuc so dien thoai',
    emailSubject: 'Mã OTP xác thực số điện thoại',
    emailHeading: 'Xác thực số điện thoại',
    emailDescription: 'Bạn đang yêu cầu xác thực số điện thoại liên kết với tài khoản.',
  },
  verify_email: {
    smsLabel: 'xac thuc dia chi email',
    emailSubject: 'Mã OTP xác thực email',
    emailHeading: 'Xác thực địa chỉ email',
    emailDescription: 'Bạn đang yêu cầu xác thực địa chỉ email liên kết với tài khoản.',
  },
  bank_account_change: {
    smsLabel: 'thay doi tai khoan ngan hang nhan tien',
    emailSubject: 'Mã OTP thay đổi tài khoản ngân hàng nhận tiền',
    emailHeading: 'Xác thực thay đổi tài khoản ngân hàng',
    emailDescription:
      'Bạn đang xác thực thao tác thay đổi tài khoản ngân hàng nhận tiền. Không chia sẻ mã này với bất kỳ ai, kể cả người tự xưng là nhân viên hỗ trợ.',
  },
};

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character] ?? character;
  });

export const getOtpSmsContent = (
  purpose: OtpPurpose,
  appName: string,
  code: string,
  ttlSeconds: number,
): string => {
  const copy = PURPOSE_COPY[purpose];
  const ttlMinutes = Math.max(1, Math.ceil(ttlSeconds / 60));
  return `Ma OTP ${copy.smsLabel} ${appName} la ${code}. Ma co hieu luc ${ttlMinutes} phut. Khong chia se ma nay voi bat ky ai.`;
};

export const getOtpEmailContent = (
  purpose: OtpPurpose,
  appName: string,
  code: string,
  ttlSeconds: number,
): { subject: string; text: string; html: string } => {
  const copy = PURPOSE_COPY[purpose];
  const ttlMinutes = Math.max(1, Math.ceil(ttlSeconds / 60));
  const safeAppName = escapeHtml(appName);
  const safeDescription = escapeHtml(copy.emailDescription);
  const safeHeading = escapeHtml(copy.emailHeading);

  return {
    subject: `${copy.emailSubject} - ${appName}`,
    text: `${copy.emailDescription}\n\nMa OTP cua ban tai ${appName} la ${code}. Ma co hieu luc ${ttlMinutes} phut. Khong chia se ma nay voi bat ky ai.`,
    html: `
      <div style="margin:0;padding:24px 12px;background:#f5f7fb;font-family:Arial,Helvetica,sans-serif;color:#1f2937;">
        <div style="max-width:520px;margin:0 auto;padding:32px;background:#ffffff;border-radius:12px;">
          <h1 style="margin:0 0 16px;font-size:22px;line-height:30px;">${safeHeading}</h1>
          <p style="margin:0 0 16px;font-size:15px;line-height:24px;">${safeDescription}</p>
          <p style="margin:0 0 16px;font-size:15px;line-height:24px;">Mã OTP của bạn tại <strong>${safeAppName}</strong> là:</p>
          <p style="margin:0 0 16px;font-size:32px;line-height:40px;font-weight:700;letter-spacing:8px;color:#2563eb;">${code}</p>
          <p style="margin:0 0 8px;font-size:14px;line-height:22px;">Mã có hiệu lực trong ${ttlMinutes} phút.</p>
          <p style="margin:0;font-size:14px;line-height:22px;color:#6b7280;">Không chia sẻ mã này với bất kỳ ai.</p>
        </div>
      </div>
    `,
  };
};
