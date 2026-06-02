import * as XLSX from 'xlsx';

/**
 * Parse a single perf sweep xlsx file.
 * Returns structured data with summary configs and simulation details.
 */
export function parsePerfSweep(arrayBuffer, fileName) {
  const wb = XLSX.read(arrayBuffer, { type: 'array' });

  // Extract model name and profile from file path/name
  // Expected: "Model X profile N.xlsx" or similar
  const { modelName, profileNum } = extractModelProfile(fileName);

  // Parse Summary sheet
  const summarySheet = wb.Sheets['Summary'];
  if (!summarySheet) {
    throw new Error(`No "Summary" sheet found in ${fileName}`);
  }

  const summaryData = XLSX.utils.sheet_to_json(summarySheet, { header: 1, defval: null });

  // Row 0 is blank/header, Row 1 has column names, Row 2+ has data
  const columns = summaryData[1];
  if (!columns) {
    throw new Error(`No column headers found in Summary sheet of ${fileName}`);
  }

  // Build column index map
  const colIdx = {};
  columns.forEach((col, i) => {
    if (col) colIdx[col] = i;
  });

  // Parse data rows - fill down Input/Output/Cache from first row
  let inputLength = null, outputLength = null, cachePercent = null;
  const configs = [];

  for (let r = 2; r < summaryData.length; r++) {
    const row = summaryData[r];
    if (!row || row.every(v => v === null || v === undefined)) continue;

    // Fill-down for merged-like cells
    if (row[colIdx['Input Length']] != null) inputLength = row[colIdx['Input Length']];
    if (row[colIdx['Output Length']] != null) outputLength = row[colIdx['Output Length']];
    if (row[colIdx['Cache %']] != null) cachePercent = row[colIdx['Cache %']];

    configs.push({
      inputLength,
      outputLength,
      cachePercent,
      gMethod: row[colIdx['G Method']],
      targetPromptG: row[colIdx['Target Prompt G']],
      batchSize: row[colIdx['Batch Size']],
      maxS: row[colIdx['Max S']],
      targetMaxS: row[colIdx['Target Max S']],
      concurrency: row[colIdx['Concurrency']],
      promptThroughput: row[colIdx['Prompt only Throughput (t/s)']],
      genThroughput: row[colIdx['Gen only Throughput (t/s)']],
      throughput: row[colIdx['Throughput (t/s)']],
      throughputPerBox: row[colIdx['Throughput / box (t/s/csx)']],
      uncachedThroughput: row[colIdx['Uncached Throughput (t/s)']],
      uncachedThroughputPerBox: row[colIdx['Uncached Throughput / box (t/s/csx)']],
      cachedThroughput: row[colIdx['Cached Throughput (t/s)']],
      cachedThroughputPerBox: row[colIdx['Cached Throughput / box (t/s/csx)']],
      ttft: row[colIdx['TTFT (sec)']],
      realPromptSpeed: row[colIdx['Real Prompt Speed (t/s/user)']],
      promptSpeedWithQueueing: row[colIdx['Prompt Speed with Queueing (t/s/user)']],
      genSpeed: row[colIdx['Gen Speed (t/s/user)']],
      rpm: row[colIdx['RPM']],
    });
  }

  // Parse G_MSL_table if present
  let gMslTable = null;
  if (wb.Sheets['G_MSL_table']) {
    const gMslData = XLSX.utils.sheet_to_json(wb.Sheets['G_MSL_table'], { header: 1, defval: null });
    if (gMslData.length > 2) {
      const contextLengths = gMslData[1].slice(1).filter(v => v != null);
      const rows = [];
      for (let r = 2; r < gMslData.length; r++) {
        const row = gMslData[r];
        if (!row || row[0] == null) continue;
        rows.push({
          g: row[0],
          speeds: row.slice(1).filter((_, i) => i < contextLengths.length),
        });
      }
      gMslTable = { contextLengths, rows };
    }
  }

  // Parse simulation sheets (concurrency sweep data)
  const simulations = [];
  for (const sheetName of wb.SheetNames) {
    if (!sheetName.startsWith('sim_')) continue;

    const simSheet = wb.Sheets[sheetName];
    const simData = XLSX.utils.sheet_to_json(simSheet, { header: 1, defval: null });

    if (simData.length < 2) continue;

    const simCols = simData[0];
    const simColIdx = {};
    simCols.forEach((col, i) => { if (col) simColIdx[col] = i; });

    const simRows = [];
    for (let r = 1; r < simData.length; r++) {
      const row = simData[r];
      if (!row || row[0] == null) continue;

      simRows.push({
        concurrency: row[simColIdx['Concurrency']],
        throughput: {
          min: row[simColIdx['Throughput Min']],
          mean: row[simColIdx['Throughput Mean']],
          max: row[simColIdx['Throughput Max']],
          median: row[simColIdx['Throughput Median']],
        },
        uncachedThroughput: {
          min: row[simColIdx['Uncached Throughput Min']],
          mean: row[simColIdx['Uncached Throughput Mean']],
          max: row[simColIdx['Uncached Throughput Max']],
          median: row[simColIdx['Uncached Throughput Median']],
        },
        cachedThroughput: {
          min: row[simColIdx['Cached Throughput Min']],
          mean: row[simColIdx['Cached Throughput Mean']],
          max: row[simColIdx['Cached Throughput Max']],
          median: row[simColIdx['Cached Throughput Median']],
        },
        ttft: {
          min: row[simColIdx['TTFT Min']],
          mean: row[simColIdx['TTFT Mean']],
          max: row[simColIdx['TTFT Max']],
          median: row[simColIdx['TTFT Median']],
        },
        realPromptSpeed: {
          min: row[simColIdx['Real Prompt Speed Min']],
          mean: row[simColIdx['Real Prompt Speed Mean']],
          max: row[simColIdx['Real Prompt Speed Max']],
          median: row[simColIdx['Real Prompt Speed Median']],
        },
        promptSpeedWithQueueing: {
          min: row[simColIdx['Prompt Speed with Queueing Min']],
          mean: row[simColIdx['Prompt Speed with Queueing Mean']],
          max: row[simColIdx['Prompt Speed with Queueing Max']],
          median: row[simColIdx['Prompt Speed with Queueing Median']],
        },
        genSpeed: {
          min: row[simColIdx['Real Gen Speed Min']],
          mean: row[simColIdx['Real Gen Speed Mean']],
          max: row[simColIdx['Real Gen Speed Max']],
          median: row[simColIdx['Real Gen Speed Median']],
        },
      });
    }

    // Parse config from sheet name: sim_<input>_<output>_<gmethod>_<g>_<batch>
    const parts = sheetName.split('_');
    simulations.push({
      sheetName,
      inputLength: parseInt(parts[1]) || null,
      outputLength: parseInt(parts[2]) || null,
      gMethod: parts[3] || null,
      targetG: parseInt(parts[4]) || null,
      batchMultiplier: parseInt(parts[5]) || null,
      data: simRows,
    });
  }

  return {
    modelName,
    profileNum,
    fileName,
    configs,
    gMslTable,
    simulations,
    // Convenience: best config (first row = baseline G1 config)
    baseline: configs[0] || null,
  };
}

/**
 * Extract model name and profile number from file path/name.
 * Handles: "Model_X_profile_N/Model X profile N.xlsx"
 *   or just "Model X profile N.xlsx"
 *   or directory-based naming
 */
function extractModelProfile(fileName) {
  // Try multiple patterns
  let match;

  // Pattern: "Model X profile N.xlsx" (in file name)
  match = fileName.match(/Model[\s_]+([A-Za-z0-9]+)[\s_]+profile[\s_]+(\d+)/i);
  if (match) {
    return { modelName: `Model ${match[1].toUpperCase()}`, profileNum: parseInt(match[2]) };
  }

  // Pattern: "Model_X_profile_N" (in path)
  match = fileName.match(/Model_([A-Za-z0-9]+)_profile_(\d+)/i);
  if (match) {
    return { modelName: `Model ${match[1].toUpperCase()}`, profileNum: parseInt(match[2]) };
  }

  // Fallback: use filename
  return { modelName: fileName.replace(/\.xlsx$/i, ''), profileNum: 0 };
}

/**
 * Process multiple uploaded files into a structured dataset.
 * Groups by model, then by profile.
 */
export function processUploads(parsedSweeps) {
  const models = {};

  for (const sweep of parsedSweeps) {
    const key = sweep.modelName;
    if (!models[key]) {
      models[key] = { name: key, profiles: {} };
    }
    models[key].profiles[sweep.profileNum] = sweep;
  }

  return models;
}

/**
 * Get profile descriptions for customer-facing labels.
 */
export function getProfileDescription(profileNum, sweep) {
  if (!sweep || !sweep.baseline) return `Profile ${profileNum}`;

  const b = sweep.baseline;
  const inp = b.inputLength;
  const out = b.outputLength;
  const cache = b.cachePercent;

  // Infer use case from parameters
  if (inp >= 50000) return `Long Context (${(inp/1000).toFixed(0)}K in / ${out} out, ${(cache*100).toFixed(0)}% cache)`;
  if (out >= 3000) return `Long Generation (${(inp/1000).toFixed(0)}K in / ${(out/1000).toFixed(1)}K out)`;
  if (cache === 0) return `Cold Start (${(inp/1000).toFixed(0)}K in / ${(out/1000).toFixed(1)}K out, no cache)`;
  if (inp <= 2000 && out <= 500) return `Short Requests (${inp} in / ${out} out)`;

  return `${(inp/1000).toFixed(0)}K in / ${out >= 1000 ? (out/1000).toFixed(1) + 'K' : out} out, ${(cache*100).toFixed(0)}% cache`;
}

/**
 * Get the color for a model (deterministic based on name).
 */
const MODEL_COLORS = [
  '#338dff', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#ec4899', '#06b6d4', '#84cc16', '#f97316', '#6366f1',
  '#14b8a6', '#e11d48', '#a855f7', '#22c55e', '#eab308',
];

export function getModelColor(modelName, allModels) {
  const sortedNames = Object.keys(allModels).sort();
  const idx = sortedNames.indexOf(modelName);
  return MODEL_COLORS[idx % MODEL_COLORS.length];
}

/**
 * Format a number for display.
 */
export function fmt(val, decimals = 1) {
  if (val == null || isNaN(val)) return '—';
  if (Math.abs(val) >= 1000000) return (val / 1000000).toFixed(decimals) + 'M';
  if (Math.abs(val) >= 1000) return (val / 1000).toFixed(decimals) + 'K';
  return val.toFixed(decimals);
}

export function fmtExact(val, decimals = 2) {
  if (val == null || isNaN(val)) return '—';
  return val.toLocaleString('en-US', { maximumFractionDigits: decimals });
}
