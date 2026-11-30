import nodemailer from "nodemailer";

// Cấu hình transporter với Gmail hoặc SMTP tùy chọn
// Nếu người dùng cung cấp GMAIL_USER và GMAIL_APP_PASSWORD trong .env thì sẽ gửi email thật qua Gmail
// Nếu chưa có, hệ thống vẫn log ra console để dev/test tức thì
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER || process.env.GMAIL_USER || "",
    pass: process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD || "",
  },
});

interface SendOtpOptions {
  toEmail: string;
  otp: string;
  type: "REGISTER" | "FORGOT_PASSWORD";
  fullName?: string;
}

export async function sendOtpEmail({ toEmail, otp, type, fullName }: SendOtpOptions): Promise<boolean> {
  const isRegister = type === "REGISTER";
  const subject = isRegister
    ? `[CleanMate] Mã xác nhận đăng ký tài khoản: ${otp}`
    : `[CleanMate] Mã xác nhận đặt lại mật khẩu: ${otp}`;

  const greeting = fullName ? `Xin chào <strong>${fullName}</strong>,` : "Xin chào Quý khách,";
  const actionDescription = isRegister
    ? "Bạn đang tạo tài khoản mới tại nền tảng dịch vụ vệ sinh <strong>CleanMate</strong>."
    : "Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>CleanMate</strong> liên kết với email này.";

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .card { max-width: 520px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #2563eb, #1d4ed8); padding: 32px 24px; text-align: center; color: #ffffff; }
        .logo-text { font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
        .content { padding: 32px 24px; }
        .greeting { font-size: 16px; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 24px; }
        .otp-box { background: #eff6ff; border: 2px dashed #93c5fd; border-radius: 12px; padding: 20px; text-align: center; margin: 24px 0; }
        .otp-label { font-size: 12px; text-transform: uppercase; font-weight: 700; color: #2563eb; letter-spacing: 1px; margin-bottom: 8px; }
        .otp-code { font-size: 36px; font-weight: 800; color: #1e40af; letter-spacing: 8px; font-family: 'Courier New', Courier, monospace; }
        .warning { font-size: 13px; color: #64748b; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 20px; margin-top: 24px; }
        .footer { background: #f8fafc; padding: 16px 24px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="logo-text">✨ CleanMate</div>
          <p style="margin: 6px 0 0; opacity: 0.9; font-size: 13px;">Dịch vụ vệ sinh & Giúp việc chuyên nghiệp</p>
        </div>
        <div class="content">
          <div class="greeting">${greeting}</div>
          <div class="desc">${actionDescription}</div>
          <div class="otp-box">
            <div class="otp-label">MÃ XÁC THỰC OTP (HẾT HẠN TRONG 5 PHÚT)</div>
            <div class="otp-code">${otp}</div>
          </div>
          <p class="warning">
            ⚠️ <strong>Lưu ý bảo mật:</strong> Tuyệt đối không chia sẻ mã này cho bất kỳ ai, bao gồm cả nhân viên hỗ trợ của CleanMate. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email.
          </p>
        </div>
        <div class="footer">
          © 2026 CleanMate Corporation • Hỗ trợ 24/7: 1900 6868 • cleanmate.vn
        </div>
      </div>
    </body>
    </html>
  `;

  console.log(`\n======================================================`);
  console.log(`[CleanMate EMAIL OTP] To: ${toEmail} | OTP: ${otp} | Type: ${type}`);
  console.log(`======================================================\n`);

  const senderEmail = process.env.EMAIL_USER || process.env.GMAIL_USER;
  const senderPass = process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD;

  if (!senderEmail || !senderPass) {
    console.error("[CleanMate Mailer] GMAIL_USER / EMAIL_USER hoặc Mật khẩu ứng dụng chưa được cấu hình trong .env.");
    return false;
  }

  try {
    await transporter.sendMail({
      from: `"CleanMate Support" <${senderEmail}>`,
      to: toEmail,
      subject,
      html: htmlContent,
    });
    return true;
  } catch (err) {
    console.error("[CleanMate Mailer] Lỗi gửi email qua SMTP:", err);
    return false;
  }
}

interface SendProviderAccountOptions {
  toEmail: string;
  companyName: string;
  fullName: string;
  password: string;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

interface SendCredentialOptions {
  toEmail: string;
  companyName: string;
  fullName: string;
  password: string;
  subject: string;
  portalLabel: string;
  introHtml: string;
  ctaLabel: string;
}

async function sendCredentialEmail({
  toEmail,
  companyName,
  fullName,
  password,
  subject,
  portalLabel,
  introHtml,
  ctaLabel,
}: SendCredentialOptions): Promise<boolean> {
  const loginUrl = `${process.env.NEXTAUTH_URL || "http://localhost:3000"}/login`;
  const safeName = escapeHtml(fullName);
  const safeEmail = escapeHtml(toEmail);
  const safePassword = escapeHtml(password);

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="vi">
    <head>
      <meta charset="UTF-8">
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 20px; color: #1e293b; }
        .card { max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
        .header { background: linear-gradient(135deg, #2563eb, #1e40af); padding: 32px 24px; text-align: center; color: #ffffff; }
        .logo-text { font-size: 24px; font-weight: 800; letter-spacing: -0.5px; }
        .content { padding: 32px 24px; }
        .greeting { font-size: 16px; margin-bottom: 12px; }
        .desc { font-size: 14px; line-height: 1.6; color: #475569; margin-bottom: 20px; }
        .cred-box { background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 20px; margin: 20px 0; }
        .cred-row { margin-bottom: 12px; font-size: 14px; }
        .cred-row:last-child { margin-bottom: 0; }
        .cred-label { font-size: 12px; text-transform: uppercase; font-weight: 700; color: #2563eb; letter-spacing: 0.5px; display: block; margin-bottom: 4px; }
        .cred-val { font-size: 16px; font-weight: 700; color: #0f172a; font-family: 'Courier New', Courier, monospace; background: #ffffff; padding: 8px 12px; border-radius: 8px; border: 1px solid #dbeafe; display: inline-block; }
        .btn-wrap { text-align: center; margin: 24px 0 8px; }
        .btn { display: inline-block; background: #2563eb; color: #ffffff !important; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 28px; border-radius: 10px; }
        .warning { font-size: 13px; color: #64748b; line-height: 1.5; border-top: 1px solid #f1f5f9; padding-top: 20px; margin-top: 24px; }
        .footer { background: #f8fafc; padding: 16px 24px; text-align: center; font-size: 12px; color: #94a3b8; border-top: 1px solid #f1f5f9; }
      </style>
    </head>
    <body>
      <div class="card">
        <div class="header">
          <div class="logo-text">✨ CleanMate</div>
          <p style="margin: 6px 0 0; opacity: 0.9; font-size: 13px;">${escapeHtml(portalLabel)}</p>
        </div>
        <div class="content">
          <div class="greeting">Xin chào <strong>${safeName}</strong>,</div>
          <div class="desc">${introHtml}</div>
          <div class="cred-box">
            <div class="cred-row">
              <span class="cred-label">Tài khoản đăng nhập (Email)</span>
              <span class="cred-val">${safeEmail}</span>
            </div>
            <div class="cred-row">
              <span class="cred-label">Mật khẩu được cấp</span>
              <span class="cred-val">${safePassword}</span>
            </div>
          </div>
          <div class="btn-wrap">
            <a href="${loginUrl}" class="btn">${escapeHtml(ctaLabel)}</a>
          </div>
          <p class="warning">
            ⚠️ <strong>Khuyến nghị bảo mật:</strong> Vui lòng đăng nhập và đổi mật khẩu ngay tại mục <em>Thông tin cá nhân</em> sau lần truy cập đầu tiên. Không chia sẻ thông tin đăng nhập này cho người không có thẩm quyền.
          </p>
        </div>
        <div class="footer">
          © 2026 CleanMate Corporation • Hỗ trợ Đối tác 24/7: 1900 6868 • cleanmate.vn
        </div>
      </div>
    </body>
    </html>
  `;

  console.log(`[CleanMate Account Mailer] Đang gửi thông tin tài khoản ("${companyName}") tới ${toEmail}`);

  const senderEmail = process.env.EMAIL_USER || process.env.GMAIL_USER;
  const senderPass = process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD;

  if (!senderEmail || !senderPass) {
    console.error("[CleanMate Mailer] GMAIL_USER / EMAIL_USER hoặc Mật khẩu ứng dụng chưa được cấu hình trong .env.");
    return false;
  }

  try {
    await transporter.sendMail({
      from: `"CleanMate Support" <${senderEmail}>`,
      to: toEmail,
      subject,
      html: htmlContent,
    });
    return true;
  } catch (err) {
    console.error("[CleanMate Mailer] Lỗi gửi email cấp tài khoản:", err);
    return false;
  }
}

interface SendReportNoticeOptions {
  toEmail: string;
  recipientName?: string;
  reportId: number;
  reportTitle: string;
  subject: string;
  message: string;
}

export async function sendReportNoticeEmail({
  toEmail,
  recipientName,
  reportId,
  reportTitle,
  subject,
  message,
}: SendReportNoticeOptions): Promise<boolean> {
  const greeting = recipientName
    ? `Xin chào <strong>${recipientName}</strong>,`
    : "Xin chào Quý khách,";
  const safeMessage = message.replace(/\n/g, "<br/>");

  const htmlContent = `
    <!DOCTYPE html>
    <html lang="vi">
    <head><meta charset="UTF-8" /></head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; background:#f8fafc; padding:20px; color:#1e293b;">
      <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:16px; border:1px solid #e2e8f0; overflow:hidden;">
        <div style="background:linear-gradient(135deg,#2563eb,#1d4ed8); padding:24px; color:#ffffff;">
          <div style="font-size:20px; font-weight:800;">CleanMate • Trung tâm Hỗ trợ &amp; Xử lý Báo cáo</div>
          <div style="font-size:12px; opacity:0.9; margin-top:4px;">Mã báo cáo #${reportId} — ${reportTitle}</div>
        </div>
        <div style="padding:24px;">
          <p style="font-size:14px; margin:0 0 12px;">${greeting}</p>
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px; font-size:14px; line-height:1.6; color:#334155;">
            ${safeMessage}
          </div>
          <p style="font-size:12px; color:#64748b; margin-top:20px;">
            Bạn có thể phản hồi trực tiếp qua mục Tin nhắn trên hệ thống CleanMate hoặc trả lời email này để được hỗ trợ thêm.
          </p>
        </div>
        <div style="background:#f8fafc; padding:14px 24px; text-align:center; font-size:12px; color:#94a3b8; border-top:1px solid #f1f5f9;">
          © 2026 CleanMate Corporation • Hotline: 1900 6868
        </div>
      </div>
    </body>
    </html>
  `;

  const senderEmail = process.env.EMAIL_USER || process.env.GMAIL_USER;
  const senderPass = process.env.EMAIL_PASS || process.env.GMAIL_APP_PASSWORD;

  if (!senderEmail || !senderPass) {
    console.log(`[CleanMate Report Email Mock] To: ${toEmail} | Subject: ${subject}`);
    return false;
  }

  try {
    await transporter.sendMail({
      from: `"CleanMate Support" <${senderEmail}>`,
      to: toEmail,
      subject,
      html: htmlContent,
    });
    return true;
  } catch (err) {
    console.error("[CleanMate Mailer] Lỗi gửi email báo cáo:", err);
    return false;
  }
}

export async function sendProviderAccountEmail({
  toEmail,
  companyName,
  fullName,
  password,
}: SendProviderAccountOptions): Promise<boolean> {
  return sendCredentialEmail({
    toEmail,
    companyName,
    fullName,
    password,
    subject: `[CleanMate] Cấp tài khoản Đối tác Doanh nghiệp: ${companyName}`,
    portalLabel: "Hệ thống Quản trị Đối tác & Doanh nghiệp",
    introHtml: `Quản trị viên <strong>CleanMate</strong> đã khởi tạo hồ sơ doanh nghiệp <strong>${escapeHtml(companyName)}</strong> và cấp tài khoản truy cập Kênh Người Bán cho đơn vị của bạn.`,
    ctaLabel: "Đăng nhập Kênh Doanh Nghiệp",
  });
}

export async function sendEmployeeAccountEmail({
  toEmail,
  companyName,
  fullName,
  password,
  roleLabel = "Nhân viên",
}: SendProviderAccountOptions & { roleLabel?: string }): Promise<boolean> {
  return sendCredentialEmail({
    toEmail,
    companyName,
    fullName,
    password,
    subject: `[CleanMate] Tài khoản ${roleLabel} tại ${companyName}`,
    portalLabel: "Cổng Nhân Viên Thực Thi Dịch Vụ",
    introHtml: `Đơn vị <strong>${escapeHtml(companyName)}</strong> đã tạo tài khoản <strong>${escapeHtml(roleLabel)}</strong> cho bạn trên hệ thống <strong>CleanMate</strong>.`,
    ctaLabel: "Đăng nhập Cổng Nhân Viên",
  });
}
