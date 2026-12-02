import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, Plus, Search, UserRound, Moon, Sun, Monitor, ChevronDown } from 'lucide-react';
import { Logo } from './ui.jsx';

export const ROUTES = [
  { id: 'overview', label: 'Overview' },
  { id: 'discover', label: 'Discover' },
  { id: 'library', label: 'Library' },
  { id: 'shelf', label: 'Reading' },
  { id: 'connections', label: 'Citation map', group: 'analyze' },
  { id: 'gaps', label: 'Gap explorer', group: 'analyze' },
  { id: 'matrix', label: 'Literature matrix', group: 'analyze' },
  { id: 'analytics', label: 'Analytics', group: 'analyze' },
  { id: 'assistant', label: 'Assistant' },
];
const ORDER = ['overview', 'discover', 'library', 'shelf', 'analyze', 'assistant'];

const THEME = { system: [Monitor, 'System theme'], light: [Sun, 'Light theme'], dark: [Moon, 'Dark theme'] };
export default function Nav({ route, go, savedCount, libraryCount, onAdd, onSearch, onAccount, signedIn, theme, onTheme }) {
  const [TIcon, tLabel] = THEME[theme] || THEME.system;
  const [open, setOpen] = useState(false);
  const badge = (id) => (id === 'shelf' ? savedCount || null : id === 'library' ? libraryCount : null);
  const groupActive = ROUTES.some((r) => r.group === 'analyze' && r.id === route);
  const link = (r) => (
    <a key={r.id} href={`#${r.id}`} className={`nav-link ${route === r.id ? 'active' : ''}`} aria-current={route === r.id ? 'page' : undefined} onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}>
      {route === r.id && <motion.span layoutId="nav-indicator" className="nav-indicator" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
      <span className="nav-text">{r.label}{badge(r.id) != null && <small>{badge(r.id)}</small>}</span>
    </a>
  );
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a href="#overview" className="brand-link" aria-label="PaperTrail home" onClick={() => setOpen(false)}><Logo height={34} /></a>
        <nav className="nav-desktop" aria-label="Primary">
          {ORDER.map((id) => id === 'analyze' ? (
            <details key="analyze" className={`nav-group ${groupActive ? 'active' : ''}`}>
              <summary className={`nav-link ${groupActive ? 'active' : ''}`}><span className="nav-text">Analyze<ChevronDown size={13} aria-hidden="true" /></span></summary>
              <div className="nav-pop">{ROUTES.filter((r) => r.group === 'analyze').map((r) => <a key={r.id} href={`#${r.id}`} aria-current={route === r.id ? 'page' : undefined} className={route === r.id ? 'active' : ''} onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}>{r.label}</a>)}</div>
            </details>
          ) : link(ROUTES.find((r) => r.id === id)))}
        </nav>
        <div className="topbar-actions">
          <button type="button" className="icon-btn hide-xs" onClick={onSearch} aria-label="Search library (Ctrl or Cmd + K)" title="Search (Ctrl/Cmd + K)"><Search size={18} /></button>
          <button type="button" className="icon-btn" onClick={onTheme} aria-label={`${tLabel}. Click to change.`} title={tLabel}><TIcon size={18} /></button>
          <button type="button" className={`icon-btn ${signedIn ? 'is-signed' : ''}`} onClick={onAccount} aria-label={signedIn ? 'Account (signed in)' : 'Account and sync'} title={signedIn ? 'Account (signed in)' : 'Account and sync'}><UserRound size={18} /></button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}><Plus size={15} /><span className="hide-sm">Add paper</span></button>
          <button type="button" className="icon-btn nav-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="mobile-nav" aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.nav id="mobile-nav" className="nav-mobile" aria-label="Primary mobile" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            {ROUTES.map((r) => (
              <a key={r.id} href={`#${r.id}`} className={route === r.id ? 'active' : ''} aria-current={route === r.id ? 'page' : undefined} onClick={() => setOpen(false)}>
                {r.label}{badge(r.id) != null && <small>{badge(r.id)}</small>}
              </a>
            ))}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
