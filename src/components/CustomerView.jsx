import React, { useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, Cell
} from 'recharts';
import { fmt, fmtExact, getModelColor, getProfileDescription } from '../utils/parseXlsx';

const PROFILE_LABELS = {
  1: { short: 'RAG / Search', icon: '🔍' },
  2: { short: 'Doc Generation', icon: '📄' },
  3: { short: 'Chat / Short', icon: '💬' },
  4: { short: 'Balanced', icon: '⚖️' },
  5: { short: 'Code / Analysis', icon: '🔧' },
  6: { short: 'Long Context Chat', icon: '📚' },
  7: { short: 'Heavy Workload', icon: '🏗️' },
};

export default function CustomerView({ models, selectedProfile, onProfileChange }) {
  const [selectedMetric, setSelectedMetric] = useState('genSpeed');

  const modelNames = Object.keys(models).sort();

  // Build comparison data for the selected profile
  const comparisonData = useMemo(() => {
    return modelNames.map(name => {
      const model = models[name];
      const sweep = model.profiles[selectedProfile];
      if (!sweep || !sweep.baseline) return null;

      const b = sweep.baseline;
      return {
        name: name.replace('Model ', ''),
        fullName: name,
        genSpeed: b.genSpeed,
        ttft: b.ttft,
        throughput: b.throughput,
        rpm: b.rpm,
        promptSpeed: b.realPromptSpeed,
        inputLength: b.inputLength,
        outputLength: b.outputLength,
        cachePercent: b.cachePercent,
      };
    }).filter(Boolean);
  }, [models, selectedProfile, modelNames]);

  // Build multi-profile comparison for radar chart
  const radarData = useMemo(() => {
    if (modelNames.length === 0) return [];

    const metrics = [
      { key: 'genSpeed', label: 'Gen Speed' },
      { key: 'ttft', label: 'TTFT (inv)', invert: true },
      { key: 'throughput', label: 'Throughput' },
      { key: 'rpm', label: 'RPM' },
      { key: 'promptSpeed', label: 'Prompt Speed' },
    ];

    // Normalize each metric across all models (0-100 scale)
    const maxVals = {};
    metrics.forEach(m => {
      maxVals[m.key] = Math.max(...comparisonData.map(d => {
        const val = m.invert ? (d[m.key] > 0 ? 1 / d[m.key] : 0) : d[m.key];
        return val || 0;
      }));
    });

    return metrics.map(m => {
      const entry = { metric: m.label };
      comparisonData.forEach(d => {
        const raw = m.invert ? (d[m.key] > 0 ? 1 / d[m.key] : 0) : d[m.key];
        entry[d.fullName] = maxVals[m.key] ? ((raw || 0) / maxVals[m.key]) * 100 : 0;
      });
      return entry;
    });
  }, [comparisonData, modelNames]);

  // Available profiles across all models
  const availableProfiles = useMemo(() => {
    const profiles = new Set();
    Object.values(models).forEach(m => {
      Object.keys(m.profiles).forEach(p => profiles.add(parseInt(p)));
    });
    return [...profiles].sort((a, b) => a - b);
  }, [models]);

  const metricConfig = {
    genSpeed: { label: 'Generation Speed', unit: 'tok/s/user', color: '#338dff', desc: 'How fast each user sees tokens stream' },
    ttft: { label: 'Time to First Token', unit: 'seconds', color: '#10b981', desc: 'Latency before the first token arrives', lowerBetter: true },
    throughput: { label: 'System Throughput', unit: 'tok/s', color: '#f59e0b', desc: 'Total tokens per second across all users' },
    rpm: { label: 'Requests Per Minute', unit: 'req/min', color: '#8b5cf6', desc: 'How many requests the system can handle' },
  };

  const currentMetric = metricConfig[selectedMetric];

  // Find best model for current metric
  const bestModel = useMemo(() => {
    if (comparisonData.length === 0) return null;
    const sorted = [...comparisonData].sort((a, b) => {
      const va = a[selectedMetric] || 0;
      const vb = b[selectedMetric] || 0;
      return currentMetric.lowerBetter ? va - vb : vb - va;
    });
    return sorted[0];
  }, [comparisonData, selectedMetric, currentMetric]);

  if (comparisonData.length === 0) {
    return (
      <div className="text-center py-16 text-slate-500">
        <p className="text-lg">No data for this profile.</p>
        <p className="text-sm mt-1">Try selecting a different traffic profile or upload more sweeps.</p>
      </div>
    );
  }

  // Profile info
  const sampleSweep = Object.values(models).find(m => m.profiles[selectedProfile])?.profiles[selectedProfile];

  return (
    <div className="space-y-6 fade-in">
      {/* Profile selector */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-400 mr-1">Traffic Profile:</span>
        {availableProfiles.map(p => {
          const label = PROFILE_LABELS[p] || { short: `Profile ${p}`, icon: '📊' };
          return (
            <button
              key={p}
              onClick={() => onProfileChange(p)}
              className={`
                px-3 py-1.5 rounded-lg text-sm font-medium transition-all
                ${selectedProfile === p
                  ? 'bg-cerebras-600 text-white shadow-lg shadow-cerebras-600/20'
                  : 'bg-surface-3 text-slate-400 hover:text-slate-200 hover:bg-surface-4'
                }
              `}
            >
              <span className="mr-1.5">{label.icon}</span>
              {label.short}
            </button>
          );
        })}
      </div>

      {/* Profile details */}
      {sampleSweep?.baseline && (
        <div className="bg-surface-2 rounded-xl p-4 border border-surface-4/50">
          <div className="flex flex-wrap gap-6 text-sm">
            <div>
              <span className="text-slate-500">Input</span>
              <span className="ml-2 font-mono text-cerebras-300">{fmt(sampleSweep.baseline.inputLength, 0)} tokens</span>
            </div>
            <div>
              <span className="text-slate-500">Output</span>
              <span className="ml-2 font-mono text-cerebras-300">{fmt(sampleSweep.baseline.outputLength, 0)} tokens</span>
            </div>
            <div>
              <span className="text-slate-500">Cache</span>
              <span className="ml-2 font-mono text-cerebras-300">{((sampleSweep.baseline.cachePercent || 0) * 100).toFixed(0)}%</span>
            </div>
            <div>
              <span className="text-slate-500">Comparing</span>
              <span className="ml-2 font-mono text-cerebras-300">{comparisonData.length} model{comparisonData.length !== 1 ? 's' : ''}</span>
            </div>
          </div>
        </div>
      )}

      {/* Metric selector + Best model callout */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.entries(metricConfig).map(([key, cfg]) => {
          const best = comparisonData.reduce((a, b) => {
            const va = a?.[key] || 0;
            const vb = b?.[key] || 0;
            return cfg.lowerBetter ? (va < vb ? a : b) : (va > vb ? a : b);
          }, comparisonData[0]);

          return (
            <button
              key={key}
              onClick={() => setSelectedMetric(key)}
              className={`
                p-4 rounded-xl border transition-all text-left
                ${selectedMetric === key
                  ? 'border-cerebras-500/50 bg-cerebras-500/5 shadow-lg shadow-cerebras-500/5'
                  : 'border-surface-4 bg-surface-2 hover:border-surface-4 hover:bg-surface-3'
                }
              `}
            >
              <div className="text-xs text-slate-500 uppercase tracking-wider">{cfg.label}</div>
              <div className="mt-1 font-mono text-xl font-semibold" style={{ color: cfg.color }}>
                {key === 'ttft' ? best?.[key]?.toFixed(3) : fmt(best?.[key], 1)}
              </div>
              <div className="mt-0.5 text-xs text-slate-500">
                {cfg.unit} · {best?.fullName}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main comparison bar chart */}
      <div className="bg-surface-2 rounded-xl border border-surface-4/50 p-5">
        <div className="flex items-baseline justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-200">{currentMetric.label}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{currentMetric.desc}</p>
          </div>
          <span className="text-xs font-mono text-slate-500">{currentMetric.unit}</span>
        </div>

        <ResponsiveContainer width="100%" height={Math.max(280, comparisonData.length * 44)}>
          <BarChart
            data={comparisonData.sort((a, b) => {
              const va = a[selectedMetric] || 0;
              const vb = b[selectedMetric] || 0;
              return currentMetric.lowerBetter ? va - vb : vb - va;
            })}
            layout="vertical"
            margin={{ top: 0, right: 30, left: 0, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#1c2536" horizontal={false} />
            <XAxis type="number" stroke="#475569" tickFormatter={v => fmt(v, 1)} />
            <YAxis
              dataKey="name"
              type="category"
              width={65}
              tick={{ fill: '#cbd5e1', fontSize: 13, fontWeight: 600 }}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: '#151c2a',
                border: '1px solid #243042',
                borderRadius: '8px',
                boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
              }}
              formatter={(value) => [
                selectedMetric === 'ttft' ? value?.toFixed(4) : fmtExact(value),
                currentMetric.label
              ]}
              labelStyle={{ color: '#e2e8f0', fontWeight: 600 }}
            />
            <Bar dataKey={selectedMetric} radius={[0, 6, 6, 0]} maxBarSize={32}>
              {comparisonData.map((entry, index) => (
                <Cell
                  key={entry.name}
                  fill={
                    entry.fullName === bestModel?.fullName
                      ? currentMetric.color
                      : `${currentMetric.color}66`
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Radar comparison (if multiple models) */}
      {comparisonData.length > 1 && radarData.length > 0 && (
        <div className="bg-surface-2 rounded-xl border border-surface-4/50 p-5">
          <h3 className="text-base font-semibold text-slate-200 mb-4">Model Capabilities Overview</h3>
          <p className="text-xs text-slate-500 mb-4">All metrics normalized to best-in-class = 100. TTFT is inverted (faster = higher).</p>

          <ResponsiveContainer width="100%" height={380}>
            <RadarChart data={radarData}>
              <PolarGrid stroke="#243042" />
              <PolarAngleAxis dataKey="metric" tick={{ fill: '#94a3b8', fontSize: 12 }} />
              <PolarRadiusAxis angle={90} domain={[0, 100]} tick={false} axisLine={false} />
              {comparisonData.map((model) => (
                <Radar
                  key={model.fullName}
                  name={model.fullName}
                  dataKey={model.fullName}
                  stroke={getModelColor(model.fullName, models)}
                  fill={getModelColor(model.fullName, models)}
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              ))}
              <Legend />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#151c2a',
                  border: '1px solid #243042',
                  borderRadius: '8px',
                }}
                formatter={(value) => [`${value.toFixed(0)}%`, '']}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Summary cards for each model */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {comparisonData.map((model) => {
          const color = getModelColor(model.fullName, models);
          const isTopGen = bestModel?.fullName === model.fullName && selectedMetric === 'genSpeed';

          return (
            <div
              key={model.fullName}
              className="bg-surface-2 rounded-xl border border-surface-4/50 p-4 relative overflow-hidden"
            >
              <div className="absolute top-0 left-0 w-full h-0.5" style={{ backgroundColor: color }} />

              <div className="flex items-center justify-between mb-3">
                <h4 className="font-semibold text-slate-200">{model.fullName}</h4>
                {isTopGen && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-xs font-medium">
                    Fastest
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <MetricCell label="Gen Speed" value={`${fmtExact(model.genSpeed, 1)} tok/s`} highlight={model.genSpeed === bestModel?.genSpeed && selectedMetric === 'genSpeed'} />
                <MetricCell label="TTFT" value={`${(model.ttft * 1000).toFixed(0)} ms`} />
                <MetricCell label="Throughput" value={`${fmt(model.throughput)} tok/s`} />
                <MetricCell label="RPM" value={`${fmtExact(model.rpm, 1)}`} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MetricCell({ label, value, highlight }) {
  return (
    <div>
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`font-mono text-sm ${highlight ? 'text-emerald-400 font-semibold' : 'text-slate-300'}`}>
        {value}
      </div>
    </div>
  );
}
