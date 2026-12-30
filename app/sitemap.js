import { absoluteUrl, siteUrl } from '../src/seo.mjs';
export const dynamic = 'force-static';
export default function sitemap() { return siteUrl ? [{ url: absoluteUrl('/') }] : []; }
