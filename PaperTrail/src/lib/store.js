import { useCallback, useEffect, useState } from 'react';


export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)'); if (!mq) return;
    const on = () => setReduced(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export const asset = (p) => `${import.meta.env.BASE_URL}${p}`;

export function useHashRoute(routes, fallback) {
  const parse = () => { const h = window.location.hash.replace('#', ''); return routes.includes(h) ? h : fallback; };
  const [route, setRoute] = useState(parse);
  useEffect(() => { const on = () => setRoute(parse()); window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  const go = useCallback((r) => { window.location.hash = r; window.scrollTo({ top: 0 }); }, []);
  return [route, go];
}
