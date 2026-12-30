'use client';
import { useState } from 'react';
export default function Login() {
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function login(event) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))) });
      if (!response.ok) throw new Error((await response.json()).error);
      window.location.assign('/owner');
    } catch (error) { setError(error.message); setBusy(false); }
  }
  return <div className="login-shell"><a className="brand" href="/">✳ tidyhome<span> A brighter kind of clean.</span></a><section className="login-card"><p className="eyebrow">OWNER WORKSPACE</p><h1>Welcome back.</h1><p>A clearer view of your day starts here.</p><form onSubmit={login}><label htmlFor="email">Email address</label><input id="email" name="email" type="email" autoComplete="username" required /><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required />{error && <p role="alert" className="error">{error}</p>}<button disabled={busy}>{busy ? 'Signing in…' : 'Sign in to workspace →'}</button></form><p className="demo-note">Portfolio demo · All customer records are fictional. Sign in with <strong>owner@tidyhome.demo</strong> and <strong>TidyHome2026!</strong></p></section></div>;
}
