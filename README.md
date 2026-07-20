# lt-mini 🏥

A highly optimized, high-performance, single-page application built on top of React, TypeScript, and Mantine CSS designed to instantly query, decrypt, and cache clinical summaries and nursing logs from the EHR system.

## ⚡️ Key Features

- **Dynamic Encounters Autocomplete**: Search field with integrated Popover showing recently loaded/cached records dynamically from browser client storage.
- **Embedded Clinical Summary Rendering**: Sanitizes and formats legacy EHR clinical summaries on-the-fly, ensuring appropriate subsection wrapping and zero horizontal layout merging.
- **Ultra-Lightweight & Modular**: High split code-base keeping individual component sizes minimal (<250 lines) with pure Mantine styling tokens (zero raw external CSS files!).
- **Unified Cache Control Panel**: Dashboard modal to inspect, query, remove, and manage client-side compressed IndexedDB storage cache.
- **Pure Bun Environment**: Built and deployed entirely using the Bun runtime, providing sub-second transpilation and deployment routines.

---

## 🛠️ Architecture Setup

The client-side layout is split into highly isolated modules:
- `src/App.tsx`: Main state controller coordinating actions and top-level responsive layout framework.
- `src/components/ClinicalSummary.tsx`: Parses raw legacy EHR HTML templates on-the-fly and applies theme-adaptive rules.
- `src/components/SettingsModal.tsx`: Visual database cache dashboard managing local IndexedDB compressions.
- `src/services/BrowserDbService.ts`: IndexedDB gateway executing compression (Gzip) and search index caching.
- `src/services/EhrService.ts`: Direct client connector querying secure EHR server gateways.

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

Before editing, please check [AGENTS.md](file:///Users/abhijithss/Documents/mini-pages-app/AGENTS.md) for strict architectural mapping, token rules, and coding boundaries.
