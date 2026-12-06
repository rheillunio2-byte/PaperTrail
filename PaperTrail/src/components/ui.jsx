import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Check, Bookmark, BookmarkCheck, AlertTriangle, Loader2, ShieldCheck, PenLine, FlaskConical } from 'lucide-react';
import { asset } from '../lib/store.js';

export function Logo({ variant = 'full', height = 34 }) {
  const img = (file, cls) => <img className={`logo-img ${cls}`} src={asset(`brand/${file}.svg`)} height={height} alt={cls === 'logo-dark-only' ? '' : 'PaperTrail'} aria-hidden={cls === 'logo-dark-only' ? 'true' : undefined} draggable="false" />;
  if (variant === 'icon') return img('papertrail-icon', 'logo-any');
  if (variant === 'light') return img('papertrail-logo-light', 'logo-any');
  // The light-background logo is swapped for the light-on-dark one when the dark theme is active.
  return <>{img('papertrail-logo', 'logo-light-only')}{img('papertrail-logo-light', 'logo-dark-only')}</>;
}

// Image with a tinted fallback so a missing file never leaves a broken-image icon.
export function Img({ src, alt, className = '', ratio = '16 / 10' }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={`img-frame ${className}`} style={{ aspectRatio: ratio }}>
      {failed ? <div className="img-fallback" role="img" aria-label={alt} /> : <img src={asset(`images/${src}`)} alt={alt} loading="lazy" onError={() => setFailed(true)} />}
    </div>
  );
}

export function Highlight({ text, query }) {
  const q = query.trim();
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>;
}

export function BookmarkButton({ saved, onToggle, label }) {
  return (
    <motion.button type="button" className={`icon-btn bookmark ${saved ? 'is-saved' : ''}`} onClick={(e) => { e.stopPropagation(); onToggle(); }} whileTap={{ scale: 0.88 }} aria-pressed={saved} aria-label={`${saved ? 'Remove from reading shelf' : 'Save to reading shelf'}: ${label}`} title={saved ? 'Remove from reading shelf' : 'Save to reading shelf'}>
      <motion.span key={String(saved)} initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }} style={{ display: 'grid' }}>
        {saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
      </motion.span>
    </motion.button>
  );
}

export function SkeletonCards({ count = 3 }) {
  return <div className="skeleton-list" aria-busy="true" aria-label="Loading papers">{Array.from({ length: count }).map((_, i) => <div className="skeleton-row" key={i}><i /><i /><i /></div>)}</div>;
}

export function EmptyState({ image, title, children, action }) {
  return (
    <div className="empty-state">
      <Img src={image} alt="" ratio="13 / 8" className="empty-art" />
      <h2>{title}</h2><p>{children}</p>{action}
    </div>
  );
}

export function Splash({ done }) {
  return (
    <AnimatePresence>
      {!done && (
        <motion.div className="splash" role="status" aria-label="Loading PaperTrail" exit={{ opacity: 0 }} transition={{ duration: 0.45 }}>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}><Logo variant="light" height={46} /></motion.div>
          <div className="splash-bar"><motion.i initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: 0.9, ease: 'easeInOut' }} /></div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Toasts({ toasts, dismiss }) {
  return (
    <div className="toasts" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} layout className={`toast ${t.kind === 'error' ? 'is-error' : ''}`} role={t.kind === 'error' ? 'alert' : undefined} initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }}>
            {t.kind === 'error' ? <AlertTriangle size={15} /> : <Check size={15} />}<span>{t.msg}</span>
            {t.action && <button type="button" onClick={() => { t.action.run(); dismiss(t.id); }}>{t.action.label}</button>}
            {t.kind === 'error' && <button type="button" className="toast-x" onClick={() => dismiss(t.id)} aria-label="Dismiss"><X size={14} /></button>}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function Spinner({ label = 'Loading' }) { return <span className="spinner" role="status" aria-label={label}><Loader2 size={16} /></span>; }

/** Inline error with optional retry. Used for failed searches / loads so failures are never silent. */
export function ErrorNotice({ children, onRetry }) {
  return <div className="error-notice" role="alert"><AlertTriangle size={18} aria-hidden="true" /><p>{children}</p>{onRetry && <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>Try again</button>}</div>;
}

const ORIGIN = {
  openalex: ['OpenAlex', ShieldCheck, 'Metadata retrieved from OpenAlex', 'is-verified'],
  crossref: ['Crossref', ShieldCheck, 'Metadata retrieved from Crossref', 'is-verified'],
  manual: ['Your entry', PenLine, 'Entered by you. Not verified against a source.', 'is-manual'],
  demo: ['Sample', FlaskConical, 'Illustrative sample record, not a real publication', 'is-demo'],
};
export function ProvenanceBadge({ origin, edited }) {
  const [label, Icon, title, cls] = ORIGIN[origin] || ORIGIN.manual;
  return <span className={`prov ${cls}`} title={title + (edited ? '. Some fields were edited by you.' : '')}><Icon size={12} aria-hidden="true" />{label}{edited ? ' · edited' : ''}</span>;
}

export const STATUS_LABEL = { none: 'No status', 'to-read': 'To read', reading: 'Reading', completed: 'Completed', important: 'Important', archived: 'Archived' };
export function StatusPill({ status }) { return status && status !== 'none' ? <span className={`status-pill s-${status}`}>{STATUS_LABEL[status]}</span> : null; }

export function ConfirmDialog({ title, children, confirmLabel = 'Delete', danger = true, onConfirm, onClose }) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal onClose={onClose} label={title}>
      <h2>{title}</h2><div className="muted confirm-body">{children}</div>
      <div className="modal-actions"><span className="spacer" /><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={async () => { setBusy(true); await onConfirm(); onClose(); }}>{confirmLabel}</button></div>
    </Modal>
  );
}

// Accessible modal: Esc to close, focus trap, focus restored on close.
export function Modal({ onClose, label, children, wide }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose); closeRef.current = onClose; // keep focus stable when the parent re-renders
  useEffect(() => {
    const prev = document.activeElement;
    const node = ref.current;
    const focusables = () => node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    focusables()[0]?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); }
      if (e.key === 'Tab') {
        const f = [...focusables()]; if (!f.length) return;
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; prev?.focus?.(); };
  }, []);
  return (
    <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(e) => e.target === e.currentTarget && closeRef.current()}>
      <motion.div ref={ref} role="dialog" aria-modal="true" aria-label={label} className={`modal ${wide ? 'wide' : ''}`} initial={{ opacity: 0, y: 22, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 14, scale: 0.98 }} transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
        <button type="button" className="icon-btn modal-close" onClick={onClose} aria-label="Close dialog"><X size={19} /></button>
        {children}
      </motion.div>
    </motion.div>
  );
}
