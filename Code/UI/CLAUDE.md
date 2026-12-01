# Project instructions for Claude Code

Project: NJ Automation — on-prem building management HMI/SCADA. This repo = UI layer (Next.js static export, to be hosted in Electron).

## Rules
- Do NOT use Next.js server features (route handlers, server actions, SSR data fetching). Static export only.
- Python FastAPI is the only backend; InfluxDB is the only database. The frontend never talks to InfluxDB or PLCs directly.
- Components must not contain hex colours: use CSS variables from `src/app/globals.css`. Keep dark/light layout identical.
- Keep presentational components data-free: data arrives through props; fetching lives in `src/lib/api` and hooks.
- Types in `src/lib/types.ts` are the contract. Change them first, then components.
- Equipment animation/state must show confirmed feedback, not the issued command.
- Run `npm run typecheck && npm run build` before finishing any task.

## Next tasks
Follow `docs/INTEGRATION-GUIDE.md` (Electron shell → API client → screens → WebSocket → commands → tests).
