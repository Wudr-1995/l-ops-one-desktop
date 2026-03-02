# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**l-ops-one-desktop** - Electron + React desktop application for legal case management (法律案件管理系统).

## Tech Stack

- **Frontend**: React 18, React Router 6, CSS
- **Backend**: Electron 22, Node.js
- **Database**: SQLite (better-sqlite3)
- **Build**: electron-builder, react-scripts (CRA)

## Development Commands

```bash
# Install dependencies
npm install

# Development mode (runs React + Electron concurrently)
npm run dev

# Build for production
npm run build

# Build and package for specific platform
npm run build-mac      # macOS (x64 + arm64)
npm run build-win      # Windows (x64 + ia32)
npm run build-linux    # Linux (AppImage)
npm run dist           # All platforms
```

## Architecture

### Main Process (Electron)
- `src/main.js` - Electron main process, handles window management, IPC handlers, menu creation
- `src/preload.js` - Secure context bridge exposing APIs to renderer via `window.electronAPI`

### Renderer Process (React)
- `src/App.js` - React app with routing
- `src/components/` - UI components (Timeline, Calendar, Case management views)
- `src/services/` - Business logic layer (caseService, timelineService, templateService)

### Data Layer
- `src/database/database.js` - DatabaseService singleton, SQLite connection and CRUD operations
- `src/templates/case-templates.yaml` - Case template definitions (7 preset legal case types)

### IPC Communication Pattern
All database and file operations go through IPC:
```
Renderer → preload.js (contextBridge) → main.js (ipcMain handlers) → services/database
```

Key IPC handlers in `main.js`:
- `db-init`, `db-query`, `db-get`, `db-exec` - Database operations
- `read-file`, `write-file` - File I/O
- `export-case-yaml`, `import-case-yaml`, `sync-case-to-yaml` - YAML sync for cases

## Database Schema

**cases** - Case records (id, case_name, case_type, status, template_id, tags)
**timeline_nodes** - Timeline events linked to cases (due_date, is_hard_deadline, status)
**case_type_templates** - Case templates with node definitions (JSON)
**tags** / **case_tags** - Tag system

## Key Services

- **templateConfigService.js** - YAML template parsing, validation, export/import
- **caseService.js** - Case CRUD operations
- **timelineService.js** - Timeline node management with auto-sync to YAML
- **caseTimelineYamlService.js** - Case data YAML synchronization (bidirectional)

## Template System

7 preset case templates defined in YAML (`src/templates/case-templates.yaml`):
1. 民事一审标准流程 (Civil First Instance)
2. 刑事辩护标准流程 (Criminal Defense)
3. 仲裁案件标准流程 (Arbitration)
4. 行政争议处理流程 (Administrative)
5. 劳动争议处理流程 (Labor Dispute)
6. 强制执行程序流程 (Enforcement)
7. 婚姻家事案件流程 (Family Law)

Each template defines nodes with: `id`, `name`, `days_from_start`, `is_hard_deadline`, `default_reminder_days`, `order`

## Component Architecture

**Timeline Editors**: Multiple timeline editor implementations exist:
- `UnifiedTimelineEditor.js` - Primary timeline editor
- `CanvasTimelineEditor.js` - Canvas-based editor
- `FullscreenTimelineEditor.js` - Full-screen mode
- `TemplateTimelineEditor.js` - Template editing
- `CaseTimelineEditor.js` - Case-specific editor

**Core Views**:
- `MultiTimelineDashboard.js` - Dashboard with multiple timelines
- `CalendarView.js` - Calendar visualization
- `CaseList.js` / `CaseDetail.js` / `CaseCreate.js` - Case management

## Important Patterns

1. **Context Isolation**: Preload script uses `contextBridge.exposeInMainWorld` for secure IPC
2. **Database Singleton**: DatabaseService is a singleton, initialized in main process
3. **YAML Auto-Sync**: Timeline changes automatically sync to YAML files via `syncCaseToYaml`
4. **Template-Driven**: New cases can be created from templates, auto-generating timeline nodes

## File Structure

```
src/
├── main.js                 # Electron main process
├── preload.js              # Context bridge
├── App.js                  # React root
├── components/             # React components
├── services/               # Business logic
│   ├── databaseService.js  # Database wrapper
│   ├── caseService.js
│   ├── timelineService.js
│   ├── templateService.js
│   ├── templateConfigService.js  # YAML template handling
│   └── caseTimelineYamlService.js # Case YAML sync
├── database/
│   └── database.js         # SQLite connection & schema
└── templates/
    └── case-templates.yaml # 7 preset case templates
```
