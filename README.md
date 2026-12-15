# Claire

Turborepo monorepo with a Next.js app.

## Requirements

- Node.js version in `.nvmrc`
- pnpm version in `package.json#packageManager` (`corepack enable`)

## Commands

| Command            | Purpose                     |
| ------------------ | --------------------------- |
| `pnpm install`     | Install deps and Git hooks  |
| `pnpm dev`         | Start all apps              |
| `pnpm build`       | Build all apps and packages |
| `pnpm lint`        | Lint all workspaces         |
| `pnpm check-types` | Type check all workspaces   |
| `pnpm format`      | Format the repository       |

## Deployment

CI deploys `apps/web` to Vercel when these GitHub settings exist:

- Variables: `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
- Secret: `VERCEL_TOKEN`

Set the Vercel project Root Directory to `apps/web`.

See `AGENTS.md` for architecture and coding rules.
