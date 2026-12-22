# Project Agent Rules

## Architecture & Stack
- **Backend:** Choose ONE per project — Go 1.22+ (`net/http`, `pgx/v5`, modular monolith in `internal/modules/`) OR TypeScript (`Hono`, `Zod`, `Drizzle ORM`, modular monolith in `src/modules/`).
- **Web:** Next.js (App Router, TS strict), `shadcn/ui`, `TanStack Query`, `TanStack Table`, `Recharts`, `unDraw`, `pnpm`.
- **Mobile:** React Native (Expo, TS strict), `gluestack-ui`, `TanStack Query`, `unDraw`, `pnpm` (`node-linker=hoisted`).

## Mandatory Workflow
1. Read `docs/prd.md`, `docs/app-flow.md`, `docs/api-contract.md`, and `DESIGN.md` before coding.
2. Initialize/use `codegraph` MCP before editing shared code (`.codegraph/` must remain gitignored).
3. Strict UI Reuse-First: check `components/ui/` first; never recreate existing `shadcn/ui` or `gluestack-ui` primitives.
4. Always work on a branch and open a Pull Request referencing the Multica issue ID.
5. Paste concrete verification outputs (`go vet`/`go test` or `pnpm tsc --noEmit`/`pnpm lint`) in the PR/issue before marking complete.