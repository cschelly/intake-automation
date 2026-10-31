'use client';
import { useEffect, useState } from 'react';

async function request(body) {
  const response = await fetch('/api/intake', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
  return data;
}

export default function Home() {
  const [data, setData] = useState({ leads: [], drafts: [], events: [] });
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const refresh = async () => setData(await request());
  useEffect(() => { refresh().catch(error => setError(error.message)); }, []);
  async function perform(work) {
    setBusy(true); setError(''); setNotice('');
    try { const result = await work(); if (result?.sheetExport?.synced === false || result?.synced === false) setError('Saved locally. Sheet export failed after retries; use Retry sheet export.'); await refresh(); } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  function ask(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const question = String(new FormData(form).get('question')).trim();
    if (!question) return;
    perform(async () => {
      const result = await request({ action: 'faq', question });
      setMessages(previous => [...previous, { question, answer: result.answer }]);
      form.reset();
      return result;
    });
  }
  function capture(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    perform(async () => {
      const result = await request({ action: 'lead', ...fields });
      setNotice(result.draftError || (result.duplicate ? 'We already have this email. Your existing inquiry was kept.' : 'Inquiry saved. The owner will review your request.'));
      form.reset();
      return result;
    });
  }
  return <main>
    <header><a className="brand" href="/owner">✳ tidyhome <span> / workspace</span></a><button className="secondary" onClick={async () => { await fetch('/api/session', { method: 'DELETE' }); window.location.assign('/owner/login'); }}>Sign out ↗</button></header><div className="dashboard-heading"><p className="eyebrow">YOUR BUSINESS, AT A GLANCE</p><h1>A little order.<br />A lot of possibility.</h1><p>Welcome back, Jamie. Here’s what needs your attention.</p></div><div className="stats"><div><small>Total inquiries</small><strong>{data.leads.length}</strong><span>Every opportunity in one place</span></div><div><small>Awaiting your approval</small><strong>{data.drafts.filter(d => d.state === 'pending_approval').length}</strong><span>Ready for a personal touch</span></div><div><small>Approved follow-ups</small><strong>{data.drafts.filter(d => d.state === 'approved').length}</strong><span>Reviewed by you. Never auto-sent.</span></div></div>{error && <p role="alert" className="error">{error}</p>}
    <section className="owner"><div className="section-title"><div><p className="eyebrow">INBOX & APPROVALS</p><h2>Review, then decide.</h2></div><div className="actions"><button className="secondary" disabled={busy} onClick={() => perform(() => request({ action: 'sync' }))}>Retry sheet export</button><button className="secondary" disabled={busy} onClick={() => perform(refresh)}>Refresh</button></div></div><p>Approval records your decision only. No message is sent automatically.</p>
      <div className="columns"><section className="card"><h3>Follow-up queue <span className="count">{data.drafts.length}</span></h3>{!data.drafts.length && <p className="empty">No drafts waiting. Submit an inquiry to generate a follow-up for review.</p>}{data.drafts.map(draft => <article key={draft.id}><span className="badge">{draft.state.replaceAll('_', ' ')}</span><h4>{data.leads.find(lead => lead.id === draft.leadId)?.name}</h4><p className="draft">{draft.text}</p>{draft.state === 'pending_approval' && <div className="actions">{['approved', 'rejected'].map(decision => <button key={decision} className={decision === 'rejected' ? 'secondary' : ''} disabled={busy} onClick={() => perform(() => request({ action: 'review', id: draft.id, decision }))}>{decision === 'approved' ? 'Approve draft' : 'Reject'}</button>)}</div>}</article>)}</section>
      <section className="card"><h3>Captured leads <span className="count">{data.leads.length}</span></h3>{!data.leads.length && <p className="empty">New inquiries will appear here.</p>}{data.leads.map(lead => <article key={lead.id}><h4>{lead.name}</h4><p>{lead.email}</p><p>{lead.details}</p><span className="badge">Sheet sync: {lead.syncState}</span></article>)}</section></div>
    </section>
    <section className="card audit"><div className="section-title"><h2>Audit log</h2><span>{data.events.length} events</span></div><p>FAQ answers, duplicate checks, integration attempts, and draft decisions.</p>{!data.events.length ? <p className="empty">Your activity will appear here.</p> : <div className="table-scroll"><table><thead><tr><th>Time</th><th>Event</th><th>Details</th></tr></thead><tbody>{[...data.events].reverse().map(({ id, at, type, ...details }) => <tr key={id}><td><time dateTime={at}>{new Date(at).toLocaleString()}</time></td><td>{type}</td><td><code>{JSON.stringify(details)}</code></td></tr>)}</tbody></table></div>}</section>
    <footer>Tidy Home · Residential cleaning intake <span>Every follow-up stays in your hands.</span></footer>
  </main>;
}
