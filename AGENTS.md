<!-- BEGIN:turborepo-agent-rules -->

# This is NOT the Turborepo you know

Turborepo configuration, task behavior, and CLI commands can vary between installed versions and may differ from your training data. Resolve the `turbo` package from this file's directory or relevant workspace; in monorepos, it may not be visible from the repository root. For example, run `node -p "require.resolve('turbo/package.json')"` from a workspace that depends on `turbo`.

Read `docs/README.md` inside that installed package first, then read the relevant pages from its `docs/` directory before changing Turborepo configuration or commands. Heed deprecation notices. These bundled docs match the installed package version and are available without network access.

This block is written and re-added by `turbo` before repository-scoped commands when an AI agent is detected. In the Turborepo source repository, its template is defined in `crates/turborepo-cli/src/cli/agent_guidance.rs`. Removing the managed block while updates are enabled means a later qualifying invocation will add it again. Set `"agentGuidance": true` in the root `turbo.json` or `turbo.jsonc` to opt in; this does not remove an existing block. Keep the block committed with your work to avoid an uncommitted change on the next agent invocation.
<!-- END:turborepo-agent-rules -->

# Claire Engineering Rules

These rules are mandatory for every change, human or agent. Tooling enforces most of them; the rest are enforced in review.

## Stack

- pnpm workspaces + Turborepo, Node version from `.nvmrc`
- Next.js App Router, React, TypeScript strict
- ESLint (flat config from `@repo/eslint-config`), Prettier, Husky, lint-staged, commitlint

## Repository Layout

```
apps/
  web/                    Next.js application
    src/
      app/                routes only: page, layout, loading, error, route handlers
      features/<feature>/ one folder per domain feature
        components/
        hooks/
        actions/
        services/
        schemas/
        types.ts
        index.ts          public API of the feature
      components/         shared app-level components
      lib/                framework-agnostic helpers and clients
      config/             env parsing and constants
packages/
  ui/                     shared presentational React components, no app logic
  eslint-config/          shared lint rules
  typescript-config/      shared tsconfig presets
```

Create a folder only when the first file needs it. No empty folders, no placeholder files.

## Architecture

- `app/` files stay thin: fetch data, compose feature components, nothing else.
- Business logic lives in `features/<feature>`. Features import each other only through their `index.ts`.
- Dependency direction: `app` → `features` → `components` / `lib` → `packages/*`. Never import upward.
- Server Components by default. Add `"use client"` only on the smallest leaf that needs it.
- Server-only code (secrets, DB, SDK clients) never lives in client components.
- Shared code moves to `packages/*` only when a second app needs it.
- Import across folders with `@/`. Relative imports only within the same folder.

## Code Style

- No comments of any kind. Names explain intent. Lint fails on comments.
- Files and folders are kebab-case. Next.js conventions are allowed: `(group)`, `[param]`, `[...slug]`, `@slot`, `_private`.
- One component per file. File name matches the export: `user-card.tsx` exports `UserCard`.
- Function declarations for components, named exports everywhere except Next.js files that require a default export.
- Types over interfaces unless declaration merging is needed. No `any`; use `unknown` and narrow.
- No barrel files except a feature's `index.ts`.
- No dead code, no unused exports, no `console.log`.
- Validate external input (forms, params, env, API responses) at the boundary.
- Prefer the platform and existing dependencies before adding a new package.

## Naming

| Kind           | Convention        | Example             |
| -------------- | ----------------- | ------------------- |
| File / folder  | kebab-case        | `user-profile.tsx`  |
| Component      | PascalCase        | `UserProfile`       |
| Hook           | `use` + camelCase | `useUserProfile`    |
| Function / var | camelCase         | `getUserProfile`    |
| Constant       | UPPER_SNAKE_CASE  | `MAX_RETRY_COUNT`   |
| Type           | PascalCase        | `UserProfile`       |
| Server action  | verb + noun       | `updateUserProfile` |

## Workflow

- Commits follow Conventional Commits: `feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`, `ci:`.
- Commit messages and PR descriptions must never mention Claude or carry AI attribution trailers. `commit-msg` and CI reject them.
- `pre-commit` runs ESLint and Prettier on staged files. `commit-msg` runs commitlint. `pre-push` runs type checks.
- Never bypass hooks with `--no-verify`.
- Before finishing a task, run: `pnpm format:check && pnpm lint && pnpm check-types && pnpm build`.
- CI runs the same checks on every push and pull request, then deploys to Vercel.

## Skills

Domain knowledge lives in `skills/<skill-name>/SKILL.md` with details in `references/`. Read the matching skill before working on that domain. `.claude/skills` links to this folder.

| Skill                            | Use for                                                                   |
| -------------------------------- | ------------------------------------------------------------------------- |
| `near-intents`                   | NEAR Intents overview, chains, assets, fees, security, bridges            |
| `near-intents-1click-api`        | Cross-chain swaps through the 1Click Swap API                             |
| `near-intents-agent-api`         | AI agent wallets with owner-signed policies and grants                    |
| `near-intents-market-makers`     | Solvers, Message Bus quotes, confidential relay                           |
| `near-intents-verifier-contract` | Direct on-chain intents on `intents.near`                                 |
| `near-intents-devkit`            | React swap widget and Intents SDK                                         |
| `flap-sh`                        | Flap Pool Launch on BNB Chain: launchers, vaults, indexer, addresses      |
| `privacy-pools`                  | Privacy Pools v2: SDK, deposits, ASP, relayer withdrawals, BNB deployment |
| `claire-router`                  | Integrating the Claire private router SDK                                 |
