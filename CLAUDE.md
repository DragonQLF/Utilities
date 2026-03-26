# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **Windows Utility Dashboard** built with Tauri v2 and Next.js 16, wrapping the TailAdmin admin dashboard template. It combines a Rust desktop application backend with a React-based frontend.

**Tech Stack:**
- **Desktop Framework:** Tauri v2.9.6 (Rust backend)
- **Frontend:** Next.js 16.1.1 with App Router
- **Styling:** TailwindCSS v4
- **UI Components:** TailAdmin dashboard (charts, forms, tables, calendar)
- **Build Target:** Static Site Generation (SSG) for Tauri webview

## Development Commands

### Running the Application
```bash
npm run tauri dev          # Start Tauri desktop app with Next.js dev server
npm run dev                # Start Next.js dev server only (for browser testing)
```

### Building
```bash
npm run tauri build        # Build production Tauri application
npm run build              # Build Next.js static export to dist/
```

### Code Quality
```bash
npm run lint               # Run Biome + ESLint checks
npm run fix                # Auto-fix linting issues
npm test                   # Run Vitest tests
```

### Tauri Window Developer Tools
Press `Ctrl+Shift+I` in the Tauri window to open Chrome DevTools.

## Critical Configuration Notes

### DO NOT Add `"type": "module"` to package.json
Next.js 16 **requires CommonJS modules** for SSR compatibility. Adding `"type": "module"` will cause the error:
```
Element type is invalid: expected a string but got: object
```
This breaks component imports because modules are treated as objects instead of functions.

### SVG Import Handling
SVG files must be processed as React components using `@svgr/webpack`. The configuration in `next.config.ts` includes:
- **Webpack rule** for webpack mode
- **Turbopack rule** for Next.js 16 default Turbopack mode

Both configurations are required because Next.js 16 uses Turbopack by default but still needs webpack fallback.

### Windows Native Bindings
This project requires platform-specific native bindings on Windows that npm sometimes fails to install due to optional dependency bugs:

**Required manual packages:**
- `@tauri-apps/cli-win32-x64-msvc`
- `lightningcss-win32-x64-msvc`
- `@tailwindcss/oxide-win32-x64-msvc`

If you encounter "Cannot find module" errors for `.node` files, install the missing native binding package with `npm install --force <package-name>` and potentially manually copy the `.node` file to the expected location.

### Static Export Configuration
Next.js is configured for static export (`output: "export"`) because Tauri requires pre-rendered static files (no SSR server):
- Images must use `unoptimized: true`
- Output directory is `dist/` (referenced in `src-tauri/tauri.conf.json`)
- Server-side features (API routes, middleware) are NOT supported

## Architecture

### Frontend Structure
```
src/
├── app/                          # Next.js App Router pages
│   ├── (admin)/                  # Admin layout group
│   │   ├── page.tsx             # Dashboard (Ecommerce)
│   │   ├── (others-pages)/      # Calendar, Profile, Forms, Tables, Charts
│   │   └── (ui-elements)/       # UI component demos
│   ├── (full-width-pages)/      # Auth pages (Sign In/Up)
│   └── layout.tsx               # Root layout with providers
├── components/                   # Reusable React components
├── context/                      # React Context providers
│   ├── SidebarContext.tsx       # Sidebar state management
│   └── ThemeContext.tsx         # Dark/light theme management
├── hooks/                        # Custom React hooks
│   ├── useModal.ts              # Modal state management
│   └── useGoBack.ts             # Navigation helper
├── icons/                        # SVG icon components (imported via @svgr)
├── layout/                       # Layout components
│   ├── AppSidebar.tsx           # Main navigation sidebar
│   └── SidebarWidget.tsx        # Sidebar widget component
└── styles/                       # Global CSS
```

### Backend Structure (Rust)
```
src-tauri/
├── src/
│   ├── main.rs                  # Entry point, calls windows_utility_dashboard_lib::run()
│   └── lib.rs                   # Tauri app setup and configuration
├── Cargo.toml                   # Rust dependencies
└── tauri.conf.json              # Tauri app configuration
```

**Important:** The library name in `Cargo.toml` is `windows_utility_dashboard_lib` (with `_lib` suffix) to avoid Windows-specific naming conflicts with the binary.

### Route Groups Pattern
Next.js route groups `(folder)` organize pages without affecting URLs:
- `(admin)/` - Pages with sidebar layout
- `(full-width-pages)/` - Pages without sidebar (auth)
- `(others-pages)/` - Secondary admin pages
- `(ui-elements)/` - UI component showcase pages

### Context Providers
The app uses React Context for global state:
- **ThemeProvider** - Dark/light mode toggle
- **SidebarProvider** - Sidebar open/closed state

Both providers wrap the entire app in `src/app/layout.tsx`.

## Key Dependencies

### UI Libraries
- **apexcharts + react-apexcharts** - Interactive charts
- **@fullcalendar/** packages - Calendar component
- **@react-jvectormap/** - World map visualizations
- **flatpickr** - Date picker
- **react-dnd** - Drag and drop
- **swiper** - Carousel/slider

### Peer Dependency Conflicts
Install packages with `--legacy-peer-deps` when encountering React version conflicts (React 19 vs libraries expecting React 16-18).

## Common Issues

### Tauri Functions in JavaScript
Importing Tauri's `invoke` or OS functions may cause `ReferenceError: window is not defined` during Next.js SSR. Solutions:
- Import Tauri functions inside client components (after mount)
- Use `"use client"` directive
- Lazy load with `next/dynamic`

### Image Optimization
`next/image` optimization is disabled (`unoptimized: true`) because it requires Vercel's server infrastructure. Use standard image handling for Tauri static exports.

### Import Aliases
TypeScript path alias `@/` maps to `src/`:
```typescript
import { useModal } from '@/hooks/useModal';  // → src/hooks/useModal
```
