export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (explicit) {
    return explicit.replace(/\/+$/, "");
  }
  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const withProto = vercelUrl.startsWith("http")
      ? vercelUrl
      : `https://${vercelUrl}`;
    return withProto.replace(/\/+$/, "");
  }
  const netlifyUrl = process.env.URL?.trim();
  if (netlifyUrl) {
    return netlifyUrl.replace(/\/+$/, "");
  }
  return "https://mizan.example.com";
}
