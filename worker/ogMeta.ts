/**
 * Rewrites relative Open Graph and Twitter card URLs in index.html to absolute HTTPS URLs
 * matching the incoming request origin so WhatsApp, Telegram, and social link scrapers
 * always resolve og:url and og:image without hardcoding a deployment domain.
 */
export function rewriteOpenGraphUrls(html: string, requestOrigin: string): string {
  const origin = requestOrigin.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[^/\s]+$/i.test(origin)) {
    return html;
  }

  return html
    .replace(
      /(<meta\s+property="og:url"\s+content=")\/("\s*\/?>)/gi,
      `$1${origin}/$2`
    )
    .replace(
      /(<meta\s+(?:property="og:image(?::secure_url)?"|name="twitter:image")\s+content=")\/og-image\.png("\s*\/?>)/gi,
      `$1${origin}/og-image.png$2`
    );
}
