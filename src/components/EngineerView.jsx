import React, { useMemo, useState } from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, BarChart, Bar, Cell,
} from 'recharts';
import { fmt, fmtExact, getModelColor } from '../utils/parseXlsx';

const SWEEP_METRICS = [
  { key: 'throughput', label: 'Throughput (tok/s)' },
  { key: 'genSpeed', label: 'Gen Speed (tok/s/user)' },
  { key: 'ttft', label: 'TTFT (sec)' },
  { key: 'rpm', label: 'RPM' },
  { key: 'realPromptSpeed', label: 'Prompt Speed (tok/s/user)' },
  { key: 'uncachedThroughput', label: 'Uncached Throughput' },
  { key: 'cachedThroughput', label: 'Cached Throughput' },
];

export default function EngineerView({ models, selectedProfile, onProfileChange }) {
  const [selectedModel, setSelectedModel] = useState(null);
  const [sweepMetric, setSweepMetric] = useState('throughput');
  const [comparisonMetric, setComparisonMetric] = useState('throughput');

  const modelNames = Object.keys(models).sort();
  const activeModel = selectedModel || modelNames[0];

  const availableProfiles = useMemo(() => {
    const profiles = new Set();
    Object.values(models).forEach(m => {
      Object.keys(m.profiles).forEach(p => profiles.add(parseInt(p)));
    });
    return [...profiles].sort((a, b) => a - b);
  }, [models]);

  const currentSweep = models[activeModel]?.profiles[selectedProfile];

  // Determine sweep axis: batch size, concurrency, or G method
  const sweepAxis = useMemo(() => {
    if (!currentSweep?.configs || currentSweep.configs.length < 2) return null;
    const cfgs = currentSweep.configs;
    // Check what varies across configs
    const batchSizes = new Set(cfgs.map(c => c.batchSize).filter(Boolean));
    const concurrencies = new Set(cfgs.map(c => c.concurrency).filter(Boolean));
    if (batchSizes.size > 1) return { key: 'batchSize', label: 'Batch Size' };
    if (concurrencies.size > 1) return { key: 'concurrency', label: 'Concurrency' };
    return { key: 'batchSize', label: 'Batch Size' };
  }, [currentSweep]);

  // Cross-model sweep comparison
  const crossModelSweepData = useMemo(() => {
    if (!sweepAxis) return [];
    const allData = {};

    modelNames.forEach(name => {
      const sweep = models[name]?.profiles[selectedProfile];
      if (!sweep?.configs) return;

      // First try simulation data if available
      if (sweep.simulations?.length > 0) {
        const sim = sweep.simulations[0];
        sim.data.forEach(row => {
          const x = row.concurrency;
          if (!allData[x]) allData[x] = { x };
          allData[x][`${name}_val`] = row[comparisonMetric]?.mean;
        });
        return;
      }

      // Otherwise use config data (batch size sweep)
      sweep.configs.forEach(cfg => {
        const x = cfg[sweepAxis.key];
        if (x == null) return;
        if (!allData[x]) allData[x] = { x };
        allData[x][`${name}_val`] = cfg[comparisonMetric];
      });
    });

    return Object.values(allData).sort((a, b) => a.x - b.x);
  }, [models, selectedProfile, modelNames, comparisonMetric, sweepAxis]);

  // Single model sweep detail
  const singleModelSweep = useMemo(() => {
    if (!currentSweep?.configs || !sweepAxis) return [];

    // If simulations exist, use them
    if (currentSweep.simulations?.length > 0) {
      return currentSweep.simulations[0].data.map(row => ({
        x: row.concurrency,
        mean: row[sweepMetric]?.mean,
        min: row[sweepMetric]?.min,
        max: row[sweepMetric]?.max,
        median: row[sweepMetric]?.median,
      }));
    }

    // Otherwise use config rows
    return currentSweep.configs.map(cfg => ({
      x: cfg[sweepAxis.key],
      mean: cfg[sweepMetric],
    }));
  }, [currentSweep, sweepMetric, sweepAxis]);

  const tipStyle = {
    backgroundColor: '#151c2a', border: '1px solid #243042',
    borderRadius: '8px', boxShadow: '0 8px 32px rgba(0,0,0,0.5)',
  };

  const xLabel = sweepAxis?.label || 'Batch Size';

  return (
    <div className="space-y-6 fade-in">
      {/* Profile + Model selectors */}
      <div className="flex flex-wrap gap-4">
        <div className="flex-1 min-w-[200px]">
          <label className="text-xs text-slate-500 uppercase tracking-wider mb-1 block">Traffic Profile</label>
          <div className="flex flex-wrap gap-1.5">
            {availableProfiles.map(p => (
              <button key={p} onClick={() => onProfileChange(p)}
                className={`px-2.5 py-1 rounded-md text-xs font-mono font-medium transition-all ${
                  selectedProfile === p ? 'bg-cerebras-600 text-white' : 'bg-surface-3 text-slate-400 hover:text-white'
                }`}>P{p}</button>
            ))}
          </div>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="text-xs text-slate-500 uppercase tracking-wider mb-1 block">Inspect Model</label>
          <div className="flex flex-wrap gap-1.5">
            {modelNames.map(name => (
              <button key={name} onClick={() => setSelectedModel(name)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                  activeModel === name ? 'text-white' : 'bg-surface-3 text-slate-400 hover:text-white'
                }`}
                style={activeModel === name ? { backgroundColor: getModelColor(name, models) } : {}}>
                {name.replace('Model ', '')}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Config table */}
      {currentSweep && (
        <div className="bg-surface-2 rounded-xl border border-surface-4/50 overflow-hidden">
          <div className="p-4 border-b border-surface-4">
            <h3 className="text-sm font-semibold text-slate-200">
              {activeModel} · Profile {selectedProfile} — All Configurations
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Input: {fmt(currentSweep.baseline?.inputLength, 0)} · Output: {fmt(currentSweep.baseline?.outputLength, 0)} · Cache: {((currentSweep.baseline?.cachePercent || 0) * 100).toFixed(0)}%
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="bg-surface-3">
                  {currentSweep.configs[0]?.gMethod != null && <th className="px-3 py-2 text-left text-slate-400 font-medium">G</th>}
                  <th className="px-3 py-2 text-left text-slate-400 font-medium">Batch</th>
                  {currentSweep.configs[0]?.concurrency != null && <th className="px-3 py-2 text-left text-slate-400 font-medium">Conc</th>}
                  <th className="px-3 py-2 text-right text-slate-400 font-medium">Throughput</th>
                  <th className="px-3 py-2 text-right text-slate-400 font-medium">Tput/box</th>
                  <th className="px-3 py-2 text-right text-slate-400 font-medium">TTFT</th>
                  <th className="px-3 py-2 text-right text-slate-400 font-medium">Gen Speed</th>
                  <th className="px-3 py-2 text-right text-slate-400 font-medium">Prompt Speed</th>
                  <th className="px-3 py-2 text-right text-slate-400 font-medium">RPM</th>
                </tr>
              </thead>
              <tbody>
                {currentSweep.configs.map((cfg, i) => (
                  <tr key={i} className="border-t border-surface-4/50 hover:bg-surface-3/50">
                    {currentSweep.configs[0]?.gMethod != null && (
                      <td className="px-3 py-2 text-slate-300">{cfg.gMethod}/{cfg.targetPromptG}</td>
                    )}
                    <td className="px-3 py-2 text-slate-300">{cfg.batchSize}</td>
                    {currentSweep.configs[0]?.concurrency != null && (
                      <td className="px-3 py-2 text-slate-300">{cfg.concurrency}</td>
                    )}
                    <td className="px-3 py-2 text-right text-cerebras-300">{fmtExact(cfg.throughput, 0)}</td>
                    <td className="px-3 py-2 text-right text-slate-400">{fmtExact(cfg.throughputPerBox, 0)}</td>
                    <td className="px-3 py-2 text-right text-emerald-400">
                      {cfg.ttft != null ? (cfg.ttft < 1 ? `${(cfg.ttft * 1000).toFixed(0)} ms` : `${cfg.ttft.toFixed(3)} s`) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right text-amber-300">{fmtExact(cfg.genSpeed, 1)}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{fmtExact(cfg.realPromptSpeed, 0)}</td>
                    <td className="px-3 py-2 text-right text-slate-300">{fmtExact(cfg.rpm, 1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Cross-model sweep comparison */}
      {crossModelSweepData.length > 1 && (
        <div className="bg-surface-2 rounded-xl border border-surface-4/50 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">{xLabel} Sweep — All Models</h3>
              <p className="text-xs text-slate-500 mt-0.5">How metrics scale with {xLabel.toLowerCase()}</p>
            </div>
            <select value={comparisonMetric} onChange={e => setComparisonMetric(e.target.value)}
              className="bg-surface-3 border border-surface-4 text-slate-300 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-cerebras-500">
              {SWEEP_METRICS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </div>
          <ResponsiveContainer width="100%" height={350}>
            <LineChart data={crossModelSweepData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1c2536" />
              <XAxis dataKey="x" stroke="#475569"
                label={{ value: xLabel, position: 'bottom', offset: -5, fill: '#64748b', fontSize: 11 }} />
              <YAxis stroke="#475569" tickFormatter={v => fmt(v, 1)} />
              <Tooltip contentStyle={tipStyle} formatter={v => [fmtExact(v, 2), '']}
                labelFormatter={l => `${xLabel}: ${l}`} />
              <Legend />
              {modelNames.map(name => {
                const sweep = models[name]?.profiles[selectedProfile];
                if (!sweep) return null;
                return (
                  <Line key={name} dataKey={`${name}_val`} name={name}
                    stroke={getModelColor(name, models)}
                    strokeWidth={name === activeModel ? 3 : 1.5}
                    dot={{ r: name === activeModel ? 4 : 2 }}
                    opacity={name === activeModel ? 1 : 0.4} />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Single model sweep detail */}
      {singleModelSweep.length > 1 && (
        <div className="bg-surface-2 rounded-xl border border-surface-4/50 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-200">{activeModel} — {xLabel} Detail</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {singleModelSweep[0]?.min != null ? 'Min/max range with mean' : 'Values by ' + xLabel.toLowerCase()}
              </p>
            </div>
            <select value={sweepMetric} onChange={e => setSweepMetric(e.target.value)}
              className="bg-surface-3 border border-surface-4 text-slate-300 text-xs rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-cerebras-500">
              {SWEEP_METRICS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={singleModelSweep}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1c2536" />
              <XAxis dataKey="x" stroke="#475569"
                label={{ value: xLabel, position: 'bottom', offset: -5, fill: '#64748b', fontSize: 11 }} />
              <YAxis stroke="#475569" tickFormatter={v => fmt(v, 1)} />
              <Tooltip contentStyle={tipStyle} formatter={(v, n) => [fmtExact(v, 2), n]} />
              <Legend />
              <Line dataKey="mean" name={singleModelSweep[0]?.min != null ? "Mean" : "Value"}
                stroke={getModelColor(activeModel, models)} strokeWidth={2.5}
                dot={{ r: 4, fill: getModelColor(activeModel, models) }} />
              {singleModelSweep[0]?.median != null && (
                <Line dataKey="median" name="Median" stroke={getModelColor(activeModel, models)}
                  strokeWidth={1.5} strokeDasharray="5 5" dot={{ r: 3 }} />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* G_MSL Table (if available) */}
      {currentSweep?.gMslTable && (
        <div className="bg-surface-2 rounded-xl border border-surface-4/50 overflow-hidden">
          <div className="p-4 border-b border-surface-4">
            <h3 className="text-sm font-semibold text-slate-200">{activeModel} — Gen Speed vs Context</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="bg-surface-3">
                  <th className="px-3 py-2 text-left text-slate-400 font-medium">G</th>
                  {currentSweep.gMslTable.contextLengths.map(c => (
                    <th key={c} className="px-3 py-2 text-right text-slate-400 font-medium">{fmt(c, 0)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {currentSweep.gMslTable.rows.map(row => {
                  const mx = Math.max(...currentSweep.gMslTable.rows.flatMap(r => r.speeds));
                  return (
                    <tr key={row.g} className="border-t border-surface-4/50">
                      <td className="px-3 py-2 text-slate-300 font-semibold">{row.g}</td>
                      {row.speeds.map((s, i) => {
                        const int = s / mx;
                        return (
                          <td key={i} className="px-3 py-2 text-right"
                            style={{ color: `rgba(51,141,255,${0.4 + int * 0.6})`, backgroundColor: `rgba(51,141,255,${int * 0.08})` }}>
                            {fmtExact(s, 0)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
