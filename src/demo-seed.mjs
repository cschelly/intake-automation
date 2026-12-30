// Fictional starting data for the demo workspace. Does nothing once there are leads.
export function seedDemo(store) {
  store.transaction(state => {
    if (state.leads.length) return;
    const people = [['Sophie Bennett','Weekly clean · 3 bedrooms · Pacific Heights'],['Daniel Kim','Move-out clean · 2 bedrooms · Mission District'],['Olivia Brooks','Deep clean · 4 bedrooms · Noe Valley']];
    for (const [index, [name, details]] of people.entries()) {
      const id = `demo-${index}`;
      state.leads.push({ id, name, email: name.toLowerCase().replace(' ', '.') + '@example.com', details, syncState: 'synced' });
      const draft = { id: `draft-${id}`, leadId: id, text: `Hi ${name.split(' ')[0]}, thanks for reaching out! We'd love to help with your home. Could you share your preferred day? We'll confirm your quote and availability before booking. Warmly, Jamie at Tidyhome`, state: index === 2 ? 'approved' : 'pending_approval' };
      state.drafts.push(draft);
      for (const type of ['lead.created','draft.pending_approval', ...(index === 2 ? ['draft.approved'] : [])]) state.events.push({ id: `${id}-${type}`, at: new Date(Date.now() - (index + 1) * 3600000).toISOString(), type, leadId: id, draftId: draft.id });
    }
  });
}
