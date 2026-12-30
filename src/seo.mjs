// Set at build time to the public origin, e.g. https://tidyhome-demo.example.
// Without it (previews, local builds) pages are noindex and robots.txt blocks crawling.
// Cloudflare's build of the main branch is the live demo.
const live = process.env.WORKERS_CI_BRANCH === 'main' ? 'https://tidyhome.christinamarie.dev' : undefined;
const configuredUrl = process.env.SITE_URL?.trim() || live;
export const siteUrl = configuredUrl ? new URL(configuredUrl) : undefined;
if (siteUrl && (siteUrl.protocol !== 'https:' || siteUrl.pathname !== '/' || siteUrl.search || siteUrl.hash || siteUrl.username || siteUrl.password)) {
  throw new Error('SITE_URL must be an HTTPS origin, such as https://your-domain.com');
}
export const absoluteUrl = path => siteUrl ? new URL(path, siteUrl).href : path;

export const SITE_NAME = 'Tidyhome demo';
export const SITE_TITLE = 'Tidyhome | Cleaning business intake automation demo';
export const SITE_DESCRIPTION = 'See intake automation for a fictional cleaning company: it answers questions, captures inquiries, and drafts follow-ups that wait for owner approval.';

// Shown on the page, and reused word for word in its structured data and llms.txt.
// Only the Cloudflare build keeps visitors apart, so only it says so.
const hosted = process.env.WORKERS_CI ? [
  { question: 'Who can see what I type?', answer: 'Only you. Each visitor gets a separate copy of the demo, tied to a cookie in their browser, and it is deleted after a day. Please still use sample details.' }
] : [];

export const ABOUT_DEMO = [
  { question: 'Is Tidyhome a real cleaning company?', answer: 'No. Tidyhome is a fictional residential cleaning company, made as a portfolio demo. No real bookings are made and no messages are sent, so please use sample details only.' },
  { question: 'What does this intake automation demo show?', answer: 'It shows how a small service business can handle new inquiries. A visitor asks a question or submits an inquiry, the system checks for duplicates by email address, and a follow-up is drafted for the owner to review.' },
  { question: 'Are follow-up messages sent automatically?', answer: 'No. Every draft waits for the owner to approve or reject it. Both decisions are recorded in an audit log, and in this demo even an approved draft is never sent.' },
  { question: 'Does the demo use live AI?', answer: 'No. The assistant uses prewritten responses, and the demo makes no OpenAI or Google Sheets calls. The source code includes an optional live mode that runs on your own accounts.' },
  { question: 'What is it built with?', answer: 'The website and owner workspace use Next.js, with SQLite for leads, drafts, and the audit log. An optional n8n workflow runs the same steps in live mode.' },
  ...hosted
];
