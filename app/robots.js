import { absoluteUrl, siteUrl } from '../src/seo.mjs';
export const dynamic = 'force-static';
export default function robots() {
  return siteUrl
    ? { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: absoluteUrl('/sitemap.xml') }
    : { rules: { userAgent: '*', disallow: '/' } };
}
