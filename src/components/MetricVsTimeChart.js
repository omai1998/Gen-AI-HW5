import { useRef } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { toPng } from 'html-to-image';

const LINE_COLOR = '#818cf8';

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div
      style={{
        background: 'rgba(15, 15, 35, 0.92)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 10,
        padding: '0.65rem 0.9rem',
        fontSize: '0.82rem',
        fontFamily: 'Inter, sans-serif',
        color: '#e2e8f0',
        boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
      }}
    >
      <p style={{ margin: '0 0 0.4rem', fontWeight: 700, color: '#fff' }}>{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ margin: '0.15rem 0', color: p.stroke }}>
          {p.name}: <strong>{Number(p.value).toLocaleString()}</strong>
        </p>
      ))}
    </div>
  );
}

export default function MetricVsTimeChart({ data, metricColumn, onEnlarge, enlarged = false }) {
  const chartRef = useRef(null);

  if (!data?.length) return null;

  const download = async (e) => {
    e?.stopPropagation?.();
    const el = chartRef.current;
    if (!el) return;
    try {
      const url = await toPng(el, { backgroundColor: 'rgba(15, 15, 35, 0.95)' });
      const a = document.createElement('a');
      a.href = url;
      a.download = `metric-vs-time-${Date.now()}.png`;
      a.click();
    } catch (err) {
      console.error('[MetricVsTimeChart] download failed', err);
    }
  };

  const height = enlarged ? 480 : 240;

  const chart = (
    <div
      ref={chartRef}
      className="metric-vs-time-chart"
      style={{
        background: 'rgba(255, 255, 255, 0.04)',
        borderRadius: 12,
        padding: '1rem 0.5rem 0.5rem',
        minHeight: height + 40,
      }}
    >
      <p className="metric-vs-time-label">
        {metricColumn || 'Metric'} vs Time
      </p>
      <ResponsiveContainer width="100%" height={height}>
        <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 60 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.07)" vertical={false} />
          <XAxis
            dataKey="dateLabel"
            tick={{ fill: 'rgba(255,255,255,0.6)', fontSize: 10, fontFamily: 'Inter,sans-serif' }}
            axisLine={{ stroke: 'rgba(255,255,255,0.12)' }}
            tickLine={false}
            angle={-35}
            textAnchor="end"
            interval={0}
          />
          <YAxis
            tick={{ fill: 'rgba(255,255,255,0.5)', fontSize: 11, fontFamily: 'Inter,sans-serif' }}
            axisLine={false}
            tickLine={false}
            width={55}
            tickFormatter={(v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${(v / 1e3).toFixed(1)}k` : v)}
          />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
          <Line
            type="monotone"
            dataKey="value"
            name={metricColumn || 'Value'}
            stroke={LINE_COLOR}
            strokeWidth={2}
            dot={{ fill: LINE_COLOR, r: 3 }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );

  if (enlarged) {
    return (
      <div style={{ position: 'relative' }}>
        {chart}
        <button
          type="button"
          className="metric-vs-time-download metric-vs-time-download-enlarged"
          onClick={download}
          style={{
            position: 'absolute',
            top: 12,
            right: 12,
          }}
        >
          Download
        </button>
      </div>
    );
  }

  return (
    <div
      className="metric-vs-time-wrap"
      onClick={onEnlarge}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onEnlarge?.()}
    >
      {chart}
      <div className="metric-vs-time-actions">
        <button type="button" className="metric-vs-time-download" onClick={download}>
          Download
        </button>
        <span className="metric-vs-time-hint">Click to enlarge</span>
      </div>
    </div>
  );
}
