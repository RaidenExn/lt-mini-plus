# lt-mini-plus

A single-page application for querying, caching, and reviewing clinical summaries and nursing logs from the EHR system.

## Key Features

- **Dynamic Encounters Autocomplete**: Search field with Popover showing recently cached records.
- **Embedded Clinical Summary Rendering**: Sanitizes and formats legacy EHR clinical summaries on-the-fly.
- **Unified Cache Control Panel**: Dashboard modal to inspect and manage client-side compressed IndexedDB storage.
- **Pure Bun Environment**: Built and deployed entirely using Bun runtime.

---

## Architecture Setup

- `src/App.tsx`: Main state controller coordinating actions and top-level layout.
- `src/components/NavigationTabs.tsx`: Tab selector and status badges.
- `src/components/VisitsTimeline.tsx`: Patient visit history table.
- `src/components/ClaimHistoryTable.tsx`: Claim history ledger with RA totals.
- `src/components/ActivitiesTable.tsx`: RCM activities grid with status badges and denial codes.
- `src/components/ActiveDiagnoses.tsx`: ICD-10 diagnoses table.
- `src/components/RemarksAndResubmissionsCard.tsx`: Resubmissions and RA remarks timeline.
- `src/components/LabResults.tsx`: Lab & radiology reports table.
- `src/components/ClinicalSummary.tsx`: Parses legacy EHR HTML summaries.
- `src/components/LogsView.tsx`: System log stream viewer.
- `src/components/SettingsModal.tsx`: Cache dashboard and appearance settings.
- `src/services/BrowserDbService.ts`: IndexedDB gateway with Gzip compression.
- `src/services/EhrService.ts`: EHR server API connector.

---

## 🚀 Commands

This project is optimized and configured exclusively for **Bun**:

```bash
# Install dependencies
bun install

# Start local hot-reload server
bun run dev

# Run Prettier style formatter
bun run format

# Compile production-ready builds
bun run build

# Deploy compiled pages live to GitHub Pages
bun run deploy
```

---

## 🛡️ Guidelines for AI Coding Agents

Before editing, please check [AGENTS.md](./AGENTS.md) for strict architectural mapping, token rules, and coding boundaries.
