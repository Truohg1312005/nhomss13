// Gửi email qua Resend (https://resend.com). Cần biến môi trường RESEND_API_KEY.
// MAIL_FROM: địa chỉ gửi, ví dụ "HRLMS <no-reply@tenmiencuaban.vn>". Bỏ trống thì dùng địa chỉ thử nghiệm của Resend
// (chỉ gửi được tới email đã đăng ký tài khoản Resend).
export const mailEnabled = () => !!process.env.RESEND_API_KEY;

export async function sendMail({ to, subject, html }) {
  if (!mailEnabled()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM || "HRLMS <onboarding@resend.dev>", to: [to], subject, html }),
    });
    if (!res.ok) console.error("mail:", res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error("mail:", e.message);
    return false;
  }
}
