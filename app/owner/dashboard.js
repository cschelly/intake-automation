'use client';
import { useEffect, useState } from 'react';
import { CLEANERS, REQUEST_STAGES } from '../../src/team.mjs';
const money = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const label = stage => stage.charAt(0).toUpperCase() + stage.slice(1);
async function request(body) {
  const response = await fetch('/api/intake', body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Request failed. Please try again.');
  return data;
}
const PAGE_SIZE = 6;

function PaginatedList({ items, name, className, emptyMessage, renderItem }) {
  const [requestedPage, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const start = (page - 1) * PAGE_SIZE;

  if (!items.length) return <p className="empty card">{emptyMessage}</p>;

  return <>
    <div className={className}>{items.slice(start, start + PAGE_SIZE).map(renderItem)}</div>
    {pageCount > 1 && <nav className="list-pagination" aria-label={name + ' pagination'}>
      <button type="button" className="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span role="status">Page {page} of {pageCount}</span>
      <button type="button" className="secondary" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</button>
    </nav>}
  </>;
}

function RequestCard({ lead, busy, save }) {
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(values.amount)) { event.currentTarget.elements.amount.setCustomValidity('Enter a dollar amount with up to two decimal places.'); event.currentTarget.elements.amount.reportValidity(); return; }
    save({ action: 'update-request', id: lead.id, cleanerId: values.cleanerId || null, stage: values.stage, amountCents: Math.round(Number(values.amount) * 100), note: values.note });
  }
  return <details className="request-card"><summary><span><strong>{lead.name}</strong><small>{lead.email}</small></span><span className={`badge stage-${lead.stage || 'new'}`}>{label(lead.stage || 'new')}</span><span className="request-assignee">{CLEANERS.find(cleaner => cleaner.id === lead.cleanerId)?.name || 'Unassigned'}</span><b>{money(lead.amountCents || 0)}</b></summary><div className="request-body"><p>{lead.details || 'No additional cleaning details provided.'}</p><form onSubmit={submit} key={lead.revision || lead.id}><div className="request-fields"><div><label htmlFor={`cleaner-${lead.id}`}>Assign house cleaner</label><select id={`cleaner-${lead.id}`} name="cleanerId" defaultValue={lead.cleanerId || ''}><option value="">Unassigned</option>{CLEANERS.map(cleaner => <option key={cleaner.id} value={cleaner.id}>{cleaner.name}</option>)}</select></div><div><label htmlFor={`stage-${lead.id}`}>Request stage</label><select id={`stage-${lead.id}`} name="stage" defaultValue={lead.stage || 'new'}>{REQUEST_STAGES.map(stage => <option key={stage} value={stage}>{label(stage)}</option>)}</select></div><div><label htmlFor={`amount-${lead.id}`}>Quote / sale value (USD)</label><input id={`amount-${lead.id}`} name="amount" type="text" inputMode="decimal" required defaultValue={((lead.amountCents || 0) / 100).toFixed(2)} onInput={event => event.currentTarget.setCustomValidity('')} /></div></div><label htmlFor={`note-${lead.id}`}>Internal handoff note</label><textarea id={`note-${lead.id}`} name="note" rows={2} maxLength={1000} defaultValue={lead.note || ''} placeholder="Access preferences, scope, or follow-up context…" /><div className="request-save"><span>Won requests count toward sales. No payment is collected.</span><button disabled={busy}>Save request</button></div></form></div></details>;
}
export default function Dashboard() {
  const [data, setData] = useState({ leads: [], drafts: [], events: [] });
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [search, setSearch] = useState(''), [stage, setStage] = useState('all'), [cleaner, setCleaner] = useState('all');
  const [approvalView, setApprovalView] = useState('pending');
  const refresh = async () => setData(await request());
  useEffect(() => { refresh().catch(error => setError(error.message)); }, []);
  async function perform(work) {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await work();
      if (result?.sheetExport?.synced === false || result?.synced === false) setError('Saved locally. Sheet export failed after retries; use Retry sheet export.');
      else setNotice('Workspace updated.');
      await refresh();
    } catch (error) { setError(error.message); } finally { setBusy(false); }
  }
  const won = data.leads.filter(lead => lead.stage === 'won');
  const open = data.leads.filter(lead => !['won', 'lost'].includes(lead.stage));
  const pending = data.drafts.filter(draft => draft.state === 'pending_approval');
  const reviewed = data.drafts.filter(draft => draft.state === 'approved' || draft.state === 'rejected');
  const visible = data.leads.filter(lead => (stage === 'all' || (lead.stage || 'new') === stage) && (cleaner === 'all' || (lead.cleanerId || 'unassigned') === cleaner) && `${lead.name} ${lead.email} ${lead.details}`.toLowerCase().includes(search.toLowerCase()));
  return <main className="owner-workspace">
    <header><a className="brand" href="/owner">✳ tidyhome <span> / workspace</span></a><button className="secondary" onClick={async () => { await fetch('/api/session', { method: 'DELETE' }); window.location.assign('/owner/login'); }}>Sign out ↗</button></header>
    <div className="dashboard-heading"><p className="eyebrow">YOUR BUSINESS, AT A GLANCE</p><h1>A little order.<br />A lot of possibility.</h1><p>Welcome back, Jamie. Assign the work, follow the opportunity, and keep your team in the loop.</p></div>
    <nav className="workspace-nav" aria-label="Workspace sections"><a href="#requests">Requests</a><a href="#follow-ups">Follow-up approvals</a><a href="#cleaners">Cleaner team</a><a href="#activity">Activity log</a></nav>
    <div className="stats sales-stats"><div><small>Open requests</small><strong>{open.length}</strong><span>{open.filter(lead => !lead.cleanerId).length} awaiting assignment</span></div><div><small>Total sales</small><strong>{won.length}</strong><span>Requests marked won</span></div><div><small>Won value</small><strong>{money(won.reduce((sum, lead) => sum + (lead.amountCents || 0), 0))}</strong><span>Recorded sale value · not payments received</span></div><div><small>Follow-ups to review</small><strong>{pending.length}</strong><span>Your approval is always required</span></div></div>
    {error && <p role="alert" className="error">{error}</p>}{notice && <p role="status" className="notice">{notice}</p>}
    <section id="requests" className="owner"><div className="section-title"><div><p className="eyebrow">REQUEST TRIAGE</p><h2>The right person for every home.</h2></div><button className="secondary" disabled={busy} onClick={() => perform(refresh)}>Refresh workspace</button></div><p>Assign a house cleaner, track the opportunity, and leave a handoff note. Expand a request to edit it.</p>
      <div className="pipeline-strip">{REQUEST_STAGES.map(item => <button key={item} className={stage === item ? 'pipeline-active' : 'secondary'} onClick={() => setStage(stage === item ? 'all' : item)} aria-pressed={stage === item}>{label(item)} <b>{data.leads.filter(lead => (lead.stage || 'new') === item).length}</b></button>)}</div>
      <div className="request-filters"><div><label htmlFor="request-search">Search requests</label><input id="request-search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, email, or cleaning needs" /></div><div><label htmlFor="cleaner-filter">House cleaner</label><select id="cleaner-filter" value={cleaner} onChange={event => setCleaner(event.target.value)}><option value="all">All cleaners</option><option value="unassigned">Unassigned</option>{CLEANERS.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div><button className="secondary" onClick={() => { setStage('all'); setCleaner('all'); setSearch(''); }}>Clear filters</button></div>
      <p className="results-count">{visible.length} of {data.leads.length} requests</p>
      <PaginatedList
        key={JSON.stringify([search, stage, cleaner])}
        items={[...visible].reverse()}
        name="Requests"
        className="requests-list"
        emptyMessage="No requests match these filters."
        renderItem={lead => <RequestCard key={lead.id} lead={lead} busy={busy} save={body => perform(() => request(body))} />}
      />
    </section>
    <section id="cleaners" className="owner"><p className="eyebrow">YOUR CLEANER TEAM</p><h2>A clear handoff. A happy team.</h2><p>Sample team members and their active request assignments. Assignment records a handoff; it does not notify anyone.</p><div className="cleaner-grid">{CLEANERS.map(item => { const assigned = open.filter(lead => lead.cleanerId === item.id); return <div className="card" key={item.id}><div className="cleaner-avatar" aria-hidden="true">{item.name.split(' ').map(part => part[0]).join('')}</div><h3>{item.name}</h3><p>{item.specialty}</p><strong>{assigned.length} active {assigned.length === 1 ? 'request' : 'requests'}</strong><button className="secondary" onClick={() => { setStage('all'); setSearch(''); setCleaner(item.id); document.getElementById('requests').scrollIntoView({ behavior: 'smooth' }); }}>View assigned requests ↗</button></div>; })}</div></section>
    <section id="follow-ups" className="owner">
      <p className="eyebrow">HUMAN APPROVAL</p>
      <h2>A personal touch, approved by you.</h2>
      <p>Approval records a decision only. No message is sent automatically, and approval does not mark a sale.</p>
      <nav className="approval-tabs" aria-label="Follow-up views">
        <button type="button" className={approvalView === 'pending' ? '' : 'secondary'} aria-pressed={approvalView === 'pending'} onClick={() => setApprovalView('pending')}>Needs approval ({pending.length})</button>
        <button type="button" className={approvalView === 'reviewed' ? '' : 'secondary'} aria-pressed={approvalView === 'reviewed'} onClick={() => setApprovalView('reviewed')}>Previously reviewed ({reviewed.length})</button>
      </nav>
      <PaginatedList
        key={approvalView}
        items={approvalView === 'pending' ? pending : reviewed}
        name="Follow-ups"
        className="followup-grid"
        emptyMessage={approvalView === 'pending' ? 'No follow-ups need approval.' : 'No follow-ups have been reviewed yet.'}
        renderItem={draft => <article className="card" key={draft.id}>
          <span className="badge">{draft.state.replaceAll('_', ' ')}</span>
          <h3>{data.leads.find(lead => lead.id === draft.leadId)?.name}</h3>
          <p className="draft">{draft.text}</p>
          {draft.state === 'pending_approval' && <div className="actions">
            {['approved', 'rejected'].map(decision => <button key={decision} className={decision === 'rejected' ? 'secondary' : ''} disabled={busy} onClick={() => perform(() => request({ action: 'review', id: draft.id, decision }))}>{decision === 'approved' ? 'Approve draft' : 'Reject'}</button>)}
          </div>}
        </article>}
      />
    </section>
    <details id="activity" className="card audit audit-disclosure"><summary><span><strong>Audit log</strong><small>FAQ answers, assignments, sales changes, and approval decisions</small></span><span>{data.events.length} events · Expand</span></summary><div className="audit-controls"><p>Business changes are saved with their previous and updated values.</p><button className="secondary" disabled={busy} onClick={() => perform(() => request({ action: 'sync' }))}>Retry sheet export</button></div>{!data.events.length ? <p className="empty">Your activity will appear here.</p> : <div className="table-scroll"><table><thead><tr><th>Time</th><th>Event</th><th>Details</th></tr></thead><tbody>{[...data.events].reverse().map(({ id, at, type, ...details }) => <tr key={id}><td><time dateTime={at}>{new Date(at).toLocaleString()}</time></td><td>{type}</td><td><code>{JSON.stringify(details)}</code></td></tr>)}</tbody></table></div>}</details>
    <footer>Tidyhome · Demo owner workspace <span>Fictional customers. Thoughtful workflows.</span></footer>
  </main>;
}
