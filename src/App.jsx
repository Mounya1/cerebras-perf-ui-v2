import React, { useState, useCallback, useMemo } from 'react';
import UploadZone from './components/UploadZone';
import CustomerView from './components/CustomerView';
import EngineerView from './components/EngineerView';
import { parsePerfSweep, processUploads } from './utils/parseXlsx';
import defaultSweeps from './data/defaultSweeps.json';

const VIEWS = {
  customer: { label: 'Customer', desc: 'Go/no-go signal for your workload', icon: '📊' },
  engineer: { label: 'Engineer', desc: 'Full projection data and diagnostics', icon: '🔧' },
};

export default function App() {
  // Pre-load the 11 default models (A–K, 7 profiles each = 77 sweeps)
  const [parsedSweeps, setParsedSweeps] = useState(() => defaultSweeps);
  const [activeView, setActiveView] = useState('customer');
  const [selectedProfile, setSelectedProfile] = useState(1);
  const [parseErrors, setParseErrors] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const models = useMemo(() => processUploads(parsedSweeps), [parsedSweeps]);
  const modelCount = Object.keys(models).length;
  const hasData = parsedSweeps.length > 0;

  const availableProfiles = useMemo(() => {
    const profiles = new Set(parsedSweeps.map(s => s.profileNum));
    return [...profiles].sort((a, b) => a - b);
  }, [parsedSweeps]);

  const effectiveProfile = useMemo(() => {
    if (availableProfiles.length === 0) return null;
    if (selectedProfile !== null && availableProfiles.includes(selectedProfile)) {
      return selectedProfile;
    }
    return availableProfiles[0];
  }, [selectedProfile, availableProfiles]);

  const handleFilesLoaded = useCallback(async (files) => {
    setIsLoading(true);
    const newSweeps = [];
    const errors = [];

    for (const { buffer, fileName } of files) {
      try {
        const sweep = parsePerfSweep(buffer, fileName);
        newSweeps.push(sweep);
      } catch (err) {
        errors.push({ fileName, error: err.message });
      }
    }

    setParsedSweeps(prev => {
      const existing = new Map(prev.map(s => [`${s.modelName}_${s.profileNum}`, s]));
      newSweeps.forEach(s => existing.set(`${s.modelName}_${s.profileNum}`, s));
      return [...existing.values()];
    });

    if (errors.length > 0) {
      setParseErrors(prev => [...prev, ...errors]);
    }
    setIsLoading(false);
  }, []);

  const handleClearData = () => {
    // Reset to default data, not empty
    setParsedSweeps(defaultSweeps);
    setParseErrors([]);
    setSelectedProfile(1);
  };

  const handleProfileChange = (p) => setSelectedProfile(p);

  const stats = useMemo(() => ({
    files: parsedSweeps.length,
    models: modelCount,
    profiles: availableProfiles.length,
  }), [parsedSweeps, modelCount, availableProfiles]);

  // Count how many are user-uploaded (not in default set)
  const defaultKeys = new Set(defaultSweeps.map(s => `${s.modelName}_${s.profileNum}`));
  const userUploadCount = parsedSweeps.filter(s => !defaultKeys.has(`${s.modelName}_${s.profileNum}`)).length;

  return (
    <div className="min-h-screen bg-surface-0">
      <header className="border-b border-surface-3 bg-surface-1/80 backdrop-blur-sm sticky top-0 z-50">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-14">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-cerebras-500 to-cerebras-700 flex items-center justify-center">
                <span className="text-white font-bold text-sm font-mono">C</span>
              </div>
              <div>
                <h1 className="text-sm font-semibold text-slate-200 leading-tight">Performance Explorer</h1>
                <p className="text-[10px] text-slate-500 leading-tight">Cerebras Inference Projections</p>
              </div>
            </div>

            <div className="flex items-center bg-surface-3 rounded-lg p-0.5">
              {Object.entries(VIEWS).map(([key, view]) => (
                <button
                  key={key}
                  onClick={() => setActiveView(key)}
                  className={`
                    px-4 py-1.5 rounded-md text-sm font-medium transition-all
                    ${activeView === key
                      ? 'bg-cerebras-600 text-white shadow-md'
                      : 'text-slate-400 hover:text-slate-200'
                    }
                  `}
                >
                  <span className="mr-1.5">{view.icon}</span>
                  {view.label}
                </button>
              ))}
            </div>

            <div className="hidden sm:flex items-center gap-4 text-xs text-slate-400">
              <span className="font-mono">
                <span className="text-cerebras-400">{stats.models}</span> model{stats.models !== 1 ? 's' : ''}
              </span>
              <span className="text-surface-4">·</span>
              <span className="font-mono">
                <span className="text-cerebras-400">{stats.profiles}</span> profile{stats.profiles !== 1 ? 's' : ''}
              </span>
              {userUploadCount > 0 && (
                <>
                  <span className="text-surface-4">·</span>
                  <span className="font-mono text-emerald-400">
                    +{userUploadCount} uploaded
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6">
        {/* Upload zone — always visible for adding more models */}
        <UploadZone onFilesLoaded={handleFilesLoaded} hasData={hasData} />

        {parseErrors.length > 0 && (
          <div className="mt-4 bg-red-500/10 border border-red-500/20 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-red-400">Parse Errors</h3>
              <button onClick={() => setParseErrors([])} className="text-xs text-red-500 hover:text-red-300">
                Dismiss
              </button>
            </div>
            {parseErrors.map((err, i) => (
              <p key={i} className="text-xs text-red-300 font-mono">
                {err.fileName}: {err.error}
              </p>
            ))}
          </div>
        )}

        {isLoading && (
          <div className="mt-8 flex items-center justify-center gap-3">
            <div className="w-5 h-5 border-2 border-cerebras-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-cerebras-300">Processing sweeps…</span>
          </div>
        )}

        {hasData && effectiveProfile !== null && (
          <div className="mt-6">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-200">
                {VIEWS[activeView].icon} {VIEWS[activeView].label} View
              </h2>
              <p className="text-sm text-slate-500">{VIEWS[activeView].desc}</p>
            </div>

            {activeView === 'customer' ? (
              <CustomerView
                models={models}
                selectedProfile={effectiveProfile}
                onProfileChange={handleProfileChange}
              />
            ) : (
              <EngineerView
                models={models}
                selectedProfile={effectiveProfile}
                onProfileChange={handleProfileChange}
              />
            )}
          </div>
        )}
      </main>

      <footer className="border-t border-surface-3 mt-12 py-4">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex items-center justify-between text-xs text-slate-600">
          <span>Cerebras Performance Explorer</span>
          <span>11 models pre-loaded · upload more to compare</span>
        </div>
      </footer>
    </div>
  );
}
