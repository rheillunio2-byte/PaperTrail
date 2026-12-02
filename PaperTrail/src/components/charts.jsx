import React from 'react';

const nice = (max) => { if (max <= 5) return 5; const p = 10 ** Math.floor(Math.log10(max)); const f = max / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
const Table = ({ label, headers, rows }) => <table className="sr-only"><caption>{label}</caption><thead><tr>{headers.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody></table>;

/** Columns: data [{label, value}]. Text alternative is a hidden table. */
export function ColumnChart({ data, label, unit = 'works', height = 170 }) {
  if (!data.length) return <p className="muted small">No data to chart.</p>;
  const W = 560, pad = { l: 34, r: 8, t: 10, b: 26 }; const max = nice(Math.max(...data.map((d) => d.value), 1)); const bw = (W - pad.l - pad.r) / data.length;
  const every = Math.ceil(data.length / 12);
  return (
    <figure className="chart" role="group" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${label}. ${data.length} bars, maximum ${Math.max(...data.map((d) => d.value))} ${unit}.`}>
        {[0, 0.5, 1].map((t) => { const y = pad.t + (height - pad.t - pad.b) * (1 - t); return <g key={t}><line x1={pad.l} x2={W - pad.r} y1={y} y2={y} className="chart-grid" /><text x={pad.l - 6} y={y + 3} textAnchor="end" className="chart-tick">{Math.round(max * t).toLocaleString()}</text></g>; })}
        {data.map((d, i) => { const h = ((height - pad.t - pad.b) * d.value) / max; const x = pad.l + i * bw; return <g key={d.label}><rect x={x + bw * 0.15} y={height - pad.b - h} width={Math.max(bw * 0.7, 1)} height={Math.max(h, d.value ? 1 : 0)} rx="2" className="chart-bar"><title>{`${d.label}: ${d.value.toLocaleString()} ${unit}`}</title></rect>{i % every === 0 && <text x={x + bw / 2} y={height - 8} textAnchor="middle" className="chart-tick">{d.label}</text>}</g>; })}
      </svg>
      <Table label={label} headers={['Label', unit]} rows={data.map((d) => [d.label, d.value])} />
    </figure>
  );
}

/** Lines: series [{name, points:[{x, y}]}]. */
export function LineChart({ series, label, yLabel = '', height = 190, percent = false }) {
  const all = series.flatMap((s) => s.points); if (all.length < 2) return <p className="muted small">Not enough data points to draw a trend.</p>;
  const W = 560, pad = { l: 40, r: 10, t: 12, b: 26 }; const xs = all.map((p) => p.x); const x0 = Math.min(...xs), x1 = Math.max(...xs); const ymax = percent ? 100 : nice(Math.max(...all.map((p) => p.y), 1));
  const X = (x) => pad.l + ((x - x0) / Math.max(x1 - x0, 1)) * (W - pad.l - pad.r), Y = (y) => pad.t + (height - pad.t - pad.b) * (1 - y / ymax);
  const colors = ['var(--forest)', 'var(--terra)', '#4f7686', '#b08a2e'];
  return (
    <figure className="chart" role="group" aria-label={label}>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${label}. ${series.length} series from ${x0} to ${x1}.`}>
        {[0, 0.5, 1].map((t) => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={Y(ymax * t)} y2={Y(ymax * t)} className="chart-grid" /><text x={pad.l - 6} y={Y(ymax * t) + 3} textAnchor="end" className="chart-tick">{Math.round(ymax * t).toLocaleString()}{percent ? '%' : ''}</text></g>)}
        {[x0, Math.round((x0 + x1) / 2), x1].map((x) => <text key={x} x={X(x)} y={height - 8} textAnchor="middle" className="chart-tick">{x}</text>)}
        {series.map((s, i) => <g key={s.name}><polyline fill="none" stroke={colors[i % colors.length]} strokeWidth="2" points={s.points.map((p) => `${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ')} />{s.points.map((p) => <circle key={p.x} cx={X(p.x)} cy={Y(p.y)} r="3" fill={colors[i % colors.length]}><title>{`${s.name} ${p.x}: ${p.y.toLocaleString()}${percent ? '%' : ''}`}</title></circle>)}</g>)}
      </svg>
      {series.length > 1 && <figcaption className="chart-legend">{series.map((s, i) => <span key={s.name}><i style={{ background: colors[i % colors.length] }} />{s.name}</span>)}</figcaption>}
      {yLabel && <figcaption className="muted small">{yLabel}</figcaption>}
      <Table label={label} headers={['Year', ...series.map((s) => s.name)]} rows={[...new Set(all.map((p) => p.x))].sort((a, b) => a - b).map((x) => [x, ...series.map((s) => s.points.find((p) => p.x === x)?.y ?? '')])} />
    </figure>
  );
}

export function HBars({ rows, label }) {
  if (!rows.length) return <p className="muted small">Nothing detected.</p>;
  const max = Math.max(1, ...rows.map((r) => r.n));
  return <ul className="bars" aria-label={label}>{rows.map((r) => <li key={r.label}><span className="bar-name" title={r.label}>{r.label}</span><span className="bar-track" aria-hidden="true"><i style={{ width: `${(r.n / max) * 100}%` }} /></span><b>{r.n}</b></li>)}</ul>;
}
