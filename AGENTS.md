# 🤖 Coding Guidelines for AI Agents (AGENTS.md)

Welcome, AI Agent! This document acts as your strict rulebook and architectural blueprint for making changes to the `lt-mini` project. Please follow these instructions to the letter.

---

## 🗺️ Project Architecture Mapping

```mermaid
graph TD
  App[src/App.tsx - Main Shell] --> Header[Header Section]
  App --> Summary[src/components/ClinicalSummary.tsx]
  App --> Settings[src/components/SettingsModal.tsx]
  App --> DB[src/services/BrowserDbService.ts]
  App --> EHR[src/services/EhrService.ts]
```

- **`src/App.tsx`**: acts purely as a top-level controller managing data-fetching state, coordinating search, and laying out the layout sections. It must be kept small and lightweight.
- **`src/components/ClinicalSummary.tsx`**: isolated UI segment that handles raw HTML rendering, inline style injections, and title text parsing.
- **`src/components/SettingsModal.tsx`**: isolated modal component managing IndexedDB cache inventory and stats tracking.
- **`src/services/`**: houses modular API service logic. Never place state variables here.

---

## ⚠️ Core Coding Rules & Principles

### 1. 🎨 Stylings and UI Layout
- **NEVER create or write to external `.css` files**.
- All styles must be managed via **Mantine native components** (like `Box`, `Stack`, `Group`, `Card`, `Paper`) and standard Mantine theme tokens (e.g. `var(--mantine-color-border)`, `var(--mantine-color-orange-filled)`).
- For custom elements that require special tag-specific overrides (like custom HTML content injection), inject a `<style>` block directly inside the rendering TSX component using pure Mantine design system variables. This ensures perfect cohesion with Light and Dark modes.

### 2. ⚡️ Code Splitting and Laziness
- Keep individual components strictly focused.
- Break down files that exceed ~400 lines into smaller helper components under `src/components/`.
- Use React features like `React.lazy` or `useMemo` for complex sub-components to ensure sub-millisecond page response metrics.

### 3. 📦 Package and Dependency Management
- This is a **BUN ONLY** project.
- Never propose `npm`, `npx`, `yarn`, or `pnpm` execution commands. Always execute commands with `bun` or `bun x`.
- When updating packages, verify that `bun.lock` is cleanly compiled.

### 4. 🧹 Linting and Formatting
- Always run the formatting pipeline after making any edits to source code files:
  ```bash
  bun run format
  ```
- Make sure that Prettier formats files uniformly before committing.

### 5. 📝 Worklog Maintenance (WORKLOG.md)
All AI agents must strictly log work sessions in `WORKLOG.md` using these formatting guidelines:
- Write in valid, factual Markdown.
- Add a date for each work session.
- Record only completed work.
- State what changed and why, listing files changed.
- Record important technical decisions or blockers.
- Add remaining TODOs, and note how the changes were verified.
- Always append new entries to the end of the file; do not overwrite old ones.
- End with the current project status (e.g., "Ready for next feature").
