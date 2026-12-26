import nodemailer from "nodemailer";

export async function sendLoginOtp(to, otp) {
  const { SMTP_HOST, SMTP_PORT = "587", SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    const error = new Error("SMTP configuration is incomplete.");
    error.code = "SMTP_CONFIG_MISSING";
    throw error;
  }

  const port = Number(SMTP_PORT);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid port number.");
  }

  const transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  await transporter.sendMail({
    from: SMTP_FROM,
    to,
    subject: "Your Water Crises Alert sign-in code",
    text: `Your sign-in code is ${otp}. It expires in 10 minutes. If you did not request it, you can ignore this email.`,
    html: `<p>Your Water Crises Alert sign-in code is:</p><p style="font-size:24px;font-weight:bold;letter-spacing:5px">${otp}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>`,
  });
}
