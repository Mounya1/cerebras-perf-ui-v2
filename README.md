# Cerebras Performance Explorer

> **Live URL:** *[paste your Vercel URL here after deployment]*

A performance projection dashboard for Cerebras inference workloads. Upload `.xlsx` perf sweep files and instantly compare models across traffic profiles — with separate views for **customers** (go/no-go signals) and **engineers** (full projection diagnostics).

## Quick Start

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build for production
npm run build

# Preview production build
npm run preview
```

Open [http://localhost:5173](http://localhost:5173) and drag-and-drop `.xlsx` perf sweep files.

## Features

- **Upload & Compare**: Drop one or many `.xlsx` sweeps; compare models side-by-side
- **Customer View**: Go/no-go metrics (gen speed, TTFT, throughput, RPM) with radar comparison
- **Engineer View**: Full config tables, concurrency sweep charts with min/max bands, G×MSL tables, anomaly detection
- **Any Model**: Handles Model A–K, Model L, or any conforming sweep — no hard-coded model lists
- **7 Traffic Profiles**: RAG/search, doc generation, chat, balanced, code/analysis, long-context, heavy workload

## Data Format

Expects `.xlsx` files following the `Model_X_profile_N/Model X profile N.xlsx` naming convention with:

- **Summary** sheet: config rows with Input Length, Output Length, Cache %, G Method, Throughput, TTFT, Gen Speed, RPM, etc.
- **G_MSL_table** sheet: gen speed lookup by G setting × context length
- **sim_*** sheets: concurrency sweep simulations with min/mean/max/median for all metrics

## Deploy to Vercel

```bash
# Install Vercel CLI
npm i -g vercel

# Deploy
vercel

# Or connect the GitHub repo at vercel.com/new
```

The project builds to a static SPA — no backend needed. Any static host (Vercel, Netlify, Cloudflare Pages, GitHub Pages) works.

## Architecture Decisions

- **React + Vite + Tailwind**: Fast builds, excellent DX, zero-config Vercel deployment
- **Client-side XLSX parsing** (SheetJS): No server needed; all processing happens in the browser. Files never leave the user's machine.
- **Recharts**: Declarative charting that composes well with React state for dynamic data
- **Two-view design**: Customer view strips away config complexity and focuses on actionable metrics. Engineer view exposes everything including simulation-level detail and anomaly flags.
- **Dynamic model/profile discovery**: The parser extracts model names and profile numbers from file names and sheet data — no enumeration of expected models anywhere in the code.

## Design Rationale

### Customer View
Customers and PMs need to answer: "Is this model fast enough for my workload?" The view surfaces 4 key metrics (gen speed, TTFT, throughput, RPM) as ranked bars with a clear "fastest" callout, plus a radar chart for capability comparison when multiple models are loaded.

### Engineer View
Engineers need to verify projections make sense. The view shows the full config matrix, concurrency-vs-throughput curves with variance bands, the G×MSL lookup table with heatmap coloring, and automatic anomaly detection (throughput regressions, TTFT spikes, high variance).

### Traffic Profile Interpretation
| Profile | Input / Output / Cache | Likely Use Case |
|---------|----------------------|-----------------|
| 1 | 10K / 333 / 50% | RAG / search — long context, short answers |
| 2 | 10K / 4000 / 0% | Document generation — long in, long out, cold |
| 3 | 3.2K / 400 / 50% | Chat / conversational — short exchanges |
| 4 | 1K / 1K / 50% | Balanced — equal in/out |
| 5 | 8K / 1K / 50% | Code analysis — long context, medium output |
| 6 | 60K / 200 / 90% | Long-context chat — huge context, short reply, high cache |
| 7 | 17K / 3.5K / 70% | Heavy workload — long everything |

### Model Size Estimates (from gen speed patterns)
Smaller models (D, H, I) show higher gen speeds; larger models (C) show lower gen speeds but may have higher quality. The gen speed × throughput relationship suggests model parameter counts roughly follow: C > B > J > F > A ≈ K > H > I > G > D > E (largest to smallest, estimated).
