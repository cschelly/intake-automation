import { ABOUT_DEMO, SITE_DESCRIPTION, SITE_NAME, absoluteUrl } from '../../src/seo.mjs';
export const dynamic = 'force-static';
export function GET() {
  const content = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

- [Open the demo](${absoluteUrl('/')}): try sample questions and submit a sample inquiry.

## About this demo

${ABOUT_DEMO.map(item => `### ${item.question}\n\n${item.answer}`).join('\n\n')}
`;
  return new Response(content, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
