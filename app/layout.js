import './globals.css';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TITLE, siteUrl } from '../src/seo.mjs';
export const metadata = {
  metadataBase: siteUrl ?? null,
  title: SITE_TITLE,
  description: SITE_DESCRIPTION,
  robots: { index: Boolean(siteUrl), follow: true },
  alternates: siteUrl ? { canonical: '/' } : undefined,
  openGraph: { title: SITE_TITLE, description: SITE_DESCRIPTION, url: siteUrl ? '/' : undefined, siteName: SITE_NAME, locale: 'en_US', type: 'website' },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION }
};
export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
