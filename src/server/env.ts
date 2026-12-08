function req(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}

export const env = {
  get appUrl() { return req("APP_URL").replace(/\/$/, ""); },
  get cpfHmacSecret() { return req("CPF_HMAC_SECRET"); },
  get patientCookieSecret() { return req("PATIENT_COOKIE_SECRET"); },
  get vapidPublic() { return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""; },
  get vapidPrivate() { return process.env.VAPID_PRIVATE_KEY ?? ""; },
  get vapidSubject() { return process.env.VAPID_SUBJECT ?? "mailto:contato@example.com"; },
  get signupCode() { return process.env.SIGNUP_CODE ?? ""; },
  get secureCookies() { return (process.env.APP_URL ?? "").startsWith("https://"); },
};
