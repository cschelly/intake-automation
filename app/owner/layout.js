// The owner workspace stays out of search results. It is not blocked in robots.txt,
// because crawlers must be able to load the page to see this noindex.
export const metadata = { title: 'Owner workspace | Tidyhome demo', robots: { index: false, follow: false }, alternates: { canonical: null } };
export default function OwnerLayout({ children }) { return children; }
