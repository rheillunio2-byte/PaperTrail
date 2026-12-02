import React, { useState } from 'react';
import { LogOut, CloudUpload, Cloud, HardDrive } from 'lucide-react';
import { Modal, ErrorNotice, Spinner } from './ui.jsx';
import { userMessage } from '../lib/errors.js';

export default function AccountModal({ auth, session, localCount, onMigrate, onClose, notify }) {
  const [mode, setMode] = useState('in'); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [info, setInfo] = useState('');
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setError(''); setInfo('');
    try {
      if (mode === 'forgot') { await auth.recover(email, `${window.location.origin}${window.location.pathname}`); setInfo('If an account exists for that address, a reset link is on its way. Check your inbox and spam folder.'); }
      else if (mode === 'in') { await auth.signIn({ email, password }); notify('Signed in'); onClose(); }
      else { const r = await auth.signUp({ email, password }); if (r.signedIn) { notify('Account created'); onClose(); } else setInfo('Account created. Check your email to confirm your address, then sign in.'); }
    } catch (er) { setError(userMessage(er)); } finally { setBusy(false); }
  };
  return (
    <Modal onClose={onClose} label="Account">
      <div className="eyebrow">Account &amp; sync</div>
      {!auth.configured ? (
        <>
          <h2>Stored on this device</h2>
          <p className="muted"><HardDrive size={15} aria-hidden="true" /> Cloud accounts are not set up in this deployment, so your library lives only in this browser. Clearing site data will erase it. Export BibTeX or CSV from the Library for backups.</p>
          <p className="muted small">To enable accounts, the site owner adds <span className="mono">VITE_SUPABASE_URL</span> and <span className="mono">VITE_SUPABASE_ANON_KEY</span> and applies <span className="mono">supabase/schema.sql</span>. See the README.</p>
          <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-primary" onClick={onClose}>Close</button></div>
        </>
      ) : session ? (
        <>
          <h2>Signed in</h2>
          <p className="muted"><Cloud size={15} aria-hidden="true" /> {session.user.email}. Your library is saved to your account and available on any device where you sign in.</p>
          {localCount > 0 && <div className="panel"><h3>Bring over this browser’s library</h3><p className="muted small">{localCount} paper{localCount === 1 ? '' : 's'} saved locally (sample papers are not uploaded). Papers already in your account are skipped.</p>
            <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={async () => { setBusy(true); setError(''); try { const r = await onMigrate(); notify(`Uploaded ${r.uploaded} paper${r.uploaded === 1 ? '' : 's'}${r.skipped ? `, ${r.skipped} skipped as duplicates` : ''}`); } catch (er) { setError(userMessage(er)); } finally { setBusy(false); } }}>{busy ? <Spinner /> : <CloudUpload size={15} />}Upload to my account</button></div>}
          {error && <ErrorNotice>{error}</ErrorNotice>}
          <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-ghost" onClick={async () => { await auth.signOut(); notify('Signed out'); onClose(); }}><LogOut size={15} />Sign out</button><button type="button" className="btn btn-primary" onClick={onClose}>Done</button></div>
        </>
      ) : (
        <>
          <h2>{mode === 'in' ? 'Sign in' : mode === 'forgot' ? 'Reset your password' : 'Create an account'}</h2>
          <p className="muted small">Sync your library across devices. Passwords are handled by the account service and are never stored by PaperTrail. Without an account everything still works in this browser.</p>
          <form onSubmit={submit} className="add-form" noValidate>
            <label className="field">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            {mode !== 'forgot' && <label className="field">Password <span className="hint">at least 8 characters</span><input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>}
            {mode === 'in' && <button type="button" className="link-btn" onClick={() => { setMode('forgot'); setError(''); setInfo(''); }}>Forgot your password?</button>}
            {error && <ErrorNotice>{error}</ErrorNotice>}{info && <p className="notice info small" role="status">{info}</p>}
            <div className="modal-actions"><button type="button" className="link-btn" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(''); setInfo(''); }}>{mode === 'in' ? 'Need an account? Create one' : mode === 'forgot' ? 'Back to sign in' : 'Have an account? Sign in'}</button><span className="spacer" /><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <Spinner />}{mode === 'in' ? 'Sign in' : mode === 'forgot' ? 'Send reset link' : 'Create account'}</button></div>
          </form>
        </>
      )}
    </Modal>
  );
}

/** Shown after the user follows a password-reset email link (a temporary session is already established). */
export function ResetPasswordModal({ auth, onClose, notify }) {
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault(); if (pw !== pw2) return setError('The two passwords do not match.');
    setBusy(true); setError('');
    try { await auth.updatePassword(pw); notify('Password updated'); onClose(); } catch (er) { setError(userMessage(er)); } finally { setBusy(false); }
  };
  return (
    <Modal onClose={onClose} label="Choose a new password">
      <div className="eyebrow">Account recovery</div><h2>Choose a new password</h2>
      <form onSubmit={submit} className="add-form" noValidate>
        <label className="field">New password <span className="hint">at least 8 characters</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus required /></label>
        <label className="field">Repeat the new password<input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required /></label>
        {error && <ErrorNotice>{error}</ErrorNotice>}
        <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-ghost" onClick={onClose}>Not now</button><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <Spinner />}Update password</button></div>
      </form>
    </Modal>
  );
}
