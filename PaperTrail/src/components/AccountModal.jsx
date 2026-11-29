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
      if (mode === 'in') { await auth.signIn({ email, password }); notify('Signed in'); onClose(); }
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
          <h2>{mode === 'in' ? 'Sign in' : 'Create an account'}</h2>
          <p className="muted small">Sync your library across devices. Passwords are handled by the account service and are never stored by PaperTrail. Without an account everything still works in this browser.</p>
          <form onSubmit={submit} className="add-form" noValidate>
            <label className="field">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label className="field">Password <span className="hint">at least 8 characters</span><input type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
            {error && <ErrorNotice>{error}</ErrorNotice>}{info && <p className="notice info small" role="status">{info}</p>}
            <div className="modal-actions"><button type="button" className="link-btn" onClick={() => { setMode(mode === 'in' ? 'up' : 'in'); setError(''); setInfo(''); }}>{mode === 'in' ? 'Need an account? Create one' : 'Have an account? Sign in'}</button><span className="spacer" /><button type="submit" className="btn btn-primary" disabled={busy}>{busy && <Spinner />}{mode === 'in' ? 'Sign in' : 'Create account'}</button></div>
          </form>
        </>
      )}
    </Modal>
  );
}
