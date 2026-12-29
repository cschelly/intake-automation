import CustomerSite from './customer-site';
import { ABOUT_DEMO, SITE_DESCRIPTION, SITE_NAME, absoluteUrl } from '../src/seo.mjs';

// Describes the demo itself. Tidyhome is fictional, so it is never marked up as a real business.
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': absoluteUrl('/#website'), name: SITE_NAME, url: absoluteUrl('/'), inLanguage: 'en' },
    { '@type': 'WebApplication', '@id': absoluteUrl('/#app'), name: 'Tidyhome intake automation demo', url: absoluteUrl('/'), description: SITE_DESCRIPTION, applicationCategory: 'BusinessApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript', isPartOf: { '@id': absoluteUrl('/#website') } },
    { '@type': 'FAQPage', '@id': absoluteUrl('/#about-demo'), mainEntity: ABOUT_DEMO.map(item => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer } })) }
  ]
};

export default function Home() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />
    <CustomerSite>
      <section id="about-demo" className="about-demo" aria-labelledby="about-demo-title"><p className="eyebrow">BEHIND THE SCENES</p><h2 id="about-demo-title">About this demo</h2><div className="about-demo-grid">{ABOUT_DEMO.map(item => <div key={item.question}><h3>{item.question}</h3><p>{item.answer}</p></div>)}</div></section>
    </CustomerSite>
  </>;
}
