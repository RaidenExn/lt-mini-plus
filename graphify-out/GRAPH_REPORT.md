# Graph Report - .  (2026-07-27)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 301 nodes · 520 edges · 15 communities (12 shown, 3 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 1 edges (avg confidence: 0.5)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `097b799d`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- App.tsx
- VisitsTimeline.tsx
- package.json
- dependencies
- ActivitiesTable.tsx
- EhrService
- LogsView.tsx
- compilerOptions
- LoggerService
- ClinicalSummary.tsx
- RemarksAndResubmissionsCard.tsx
- compilerOptions
- BrowserDbService
- ErrorBoundary
- vite-env.d.ts

## God Nodes (most connected - your core abstractions)
1. `EhrService` - 26 edges
2. `LoggerService` - 21 edges
3. `useThemeStore` - 18 edges
4. `compilerOptions` - 16 edges
5. `BrowserDbService` - 10 edges
6. `AppCard()` - 9 edges
7. `LogDbService` - 9 edges
8. `useAppStore` - 9 edges
9. `showToast()` - 8 edges
10. `App()` - 7 edges

## Surprising Connections (you probably didn't know these)
- `showToast()` --references--> `react`  [EXTRACTED]
  src/utils/toast.ts → package.json
- `LogsView()` --calls--> `showToast()`  [EXTRACTED]
  src/components/LogsView.tsx → src/utils/toast.ts
- `ActivitiesTableProps` --references--> `ClaimHistoryItem`  [EXTRACTED]
  src/components/ActivitiesTable.tsx → src/types/claimHistory.ts
- `ClaimHistoryTableProps` --references--> `ClaimHistoryItem`  [EXTRACTED]
  src/components/ClaimHistoryTable.tsx → src/types/claimHistory.ts
- `LabResults()` --calls--> `useThemeStore`  [EXTRACTED]
  src/components/LabResults.tsx → src/theme/themeStore.ts

## Import Cycles
- None detected.

## Communities (15 total, 3 thin omitted)

### Community 0 - "App.tsx"
Cohesion: 0.10
Nodes (35): App(), fetchEncounter(), LogsView, HeaderSearchBar(), NavigationTabs(), NavigationTabsProps, resolveRawApptStatus(), resolveRawQueueStatus() (+27 more)

### Community 1 - "VisitsTimeline.tsx"
Cohesion: 0.13
Nodes (21): ActiveDiagnoses(), ActiveDiagnosesProps, DIAGNOSES_COLUMNS, Diagnosis, ColumnDef, DataTableCard(), DataTableCardProps, Attachment (+13 more)

### Community 2 - "package.json"
Cohesion: 0.07
Nodes (25): gh-pages, devDependencies, gh-pages, prettier, @types/react, @types/react-dom, typescript, vite (+17 more)

### Community 3 - "dependencies"
Cohesion: 0.08
Nodes (25): dayjs, idb, ky, lucide-react, @mantine/core, @mantine/dates, @mantine/hooks, @mantine/notifications (+17 more)

### Community 4 - "ActivitiesTable.tsx"
Cohesion: 0.16
Nodes (18): ActivitiesTable(), ActivitiesTableProps, ActivityItem, anyActivityHasRa(), hasRaData(), mapRaStatus(), num(), ClaimHistoryTable() (+10 more)

### Community 5 - "EhrService"
Cohesion: 0.15
Nodes (4): DEFAULT_SETTINGS, EHR_ENDPOINTS, EhrSettings, EhrService

### Community 6 - "LogsView.tsx"
Cohesion: 0.10
Nodes (11): LogsView(), LogCategory, LogChunkRecord, LogDbService, LogEntry, LogCategory, LogEntry, LogListener (+3 more)

### Community 7 - "compilerOptions"
Cohesion: 0.09
Nodes (21): DOM, DOM.Iterable, ES2022, src, compilerOptions, allowImportingTsExtensions, isolatedModules, jsx (+13 more)

### Community 9 - "ClinicalSummary.tsx"
Cohesion: 0.16
Nodes (14): ClinicalSummary(), ClinicalSummaryProps, ParsedClinicalSummary, parseEmrSummaryHtml(), parseSignatureDetails(), SummaryCategory, SummaryFieldItem, SummaryMetadataItem (+6 more)

### Community 10 - "RemarksAndResubmissionsCard.tsx"
Cohesion: 0.29
Nodes (10): buildResubmissionRows(), correctionType(), getRemarkDate(), getRemarkSource(), getRemarkText(), getRemarkUser(), isResubmissionFile(), RemarksAndResubmissionsCard() (+2 more)

### Community 11 - "compilerOptions"
Cohesion: 0.20
Nodes (9): vite.config.ts, compilerOptions, allowSyntheticDefaultImports, composite, module, moduleResolution, skipLibCheck, strict (+1 more)

### Community 13 - "ErrorBoundary"
Cohesion: 0.22
Nodes (3): ErrorBoundary, Props, State

## Knowledge Gaps
- **93 isolated node(s):** `name`, `private`, `version`, `type`, `dev` (+88 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dependencies` connect `dependencies` to `package.json`?**
  _High betweenness centrality (0.255) - this node is a cross-community bridge._
- **Why does `showToast()` connect `App.tsx` to `dependencies`, `LogsView.tsx`?**
  _High betweenness centrality (0.252) - this node is a cross-community bridge._
- **Why does `react` connect `dependencies` to `App.tsx`?**
  _High betweenness centrality (0.246) - this node is a cross-community bridge._
- **What connects `name`, `private`, `version` to the rest of the system?**
  _93 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09951690821256039 - nodes in this community are weakly interconnected._
- **Should `VisitsTimeline.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12698412698412698 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.07407407407407407 - nodes in this community are weakly interconnected._