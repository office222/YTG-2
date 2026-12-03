# TubeGenerator Accounts recovery snapshot

Recovered from the preserved archive `TubeGenerator-Accounts-Preservation-20261019.zip`.

- Original Accounts source commit: `f1f52e58983bf0ee1f1626f00c4f5e070dcf0eb8`
- Original prototype/base commit: `e8192db024a7881491d00bc1112f62e8d15ceb00`
- Original archive SHA-256: `ff7be8112ad88f1971eb222a7bb0f05919d0b55cd338011ade9f5030c50cc23d`
- The source archive contains a Git history bundle and SHA-256 manifest for 120 project files; the original archive remains preserved in the user's ChatGPT Library.
- This recovery snapshot is an isolated overlay under `recovery/accounts-source/`. It does not replace the existing Studio or Rendobar work. The existing server-only Rendobar adapter remains present unchanged from the branch's `feat/real-video-renderer-poc` base.
- Runtime in the recovered release: Node.js 22.13+ with built-in `node:sqlite`, persistent writable local disk, and a Node server. It is not a Cloudflare Workers backend.
- The recovered Accounts API is separate from video rendering. It contains no paid provider calls.

## Included account implementation

The recovery folder contains the functional account-layer additions and replacements from the original 14-file source change:

- `server/backend.mjs`: SQLite-backed signup, login, session, and private saved-project API.
- `server/backend.d.mts`: TypeScript declaration for the API handler.
- `src/server.ts`: original TanStack server-entry adapter routing `/api/*` to the Accounts backend.
- `src/lib/auth.ts`: browser client for server sessions.
- `src/routes/auth.tsx`: signup/login UI wired to the server session API.
- `src/routes/app.tsx`: authenticated application shell and logout flow.
- `src/routes/app.index.tsx`: dashboard integration for saved projects.
- `src/components/SavedProjects.tsx`: saved channel-project brief UI.
- `tests/backend.test.mjs`: backend security, ownership, persistence, and session tests.
- `RELEASE-ACCOUNTS-AND-PROJECTS.md`: release scope and deployment constraints.
- `.env.example`, `reference/package.json`, `reference/vite.config.ts`, and `reference/gitignore-additions.txt`: runtime and configuration references.

## Test result

The recovered backend test suite was run from the extracted preservation bundle with Node.js v22.16.0:
`node --test tests/*.test.mjs`

Result: **3 tests passed, 0 failed**.

This is a source recovery checkpoint, not a claim that the backend is integrated with the current YTG-2 Cloudflare/Nitro deployment or tested on the new Namecheap hosting. Keep it isolated until the final hosting runtime and database persistence are confirmed. The original Git bundle itself remains in the preserved ZIP; this branch contains the recoverable Accounts implementation overlay, not a rewritten copy of the historical commit graph.
