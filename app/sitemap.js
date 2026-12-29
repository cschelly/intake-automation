import { absoluteUrl, siteUrl } from '../src/seo.mjs';
export default function sitemap() { return siteUrl ? [{ url: absoluteUrl('/') }] : []; }
