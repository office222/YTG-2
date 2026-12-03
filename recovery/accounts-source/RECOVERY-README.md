# TubeGenerator Accounts recovery snapshot

Recovered from the preserved archive `TubeGenerator-Accounts-Preservation-20261019.zip`.

- Original Accounts source commit: `f1f52e58983bf0ee1f1626f00c4f5e070dcf0eb8`
- Original prototype/base commit: `e8192db`
- This recovery snapshot is an isolated source overlay. It does not replace the existing Studio or Rendobar work.
- The source archive includes the full original Git history bundle and a SHA-256 manifest for 120 project files. The original archive remains preserved in the user's ChatGPT Library.
- Runtime in the recovered release: Node.js 22.13+ with built-in `node:sqlite`, persistent writable local disk, and a Node server. It is not a Cloudflare Workers backend.
- The recovered Accounts API is separate from video rendering. It contains no paid provider calls.

## Included account implementation

- `server/backend.mjs`: SQLite-backed signup, login, session, and private saved-project API.
- `server/backend.d.mts`: TypeScript declaration for the API handler.
- `src/server.ts`: original TanStack server entry adapter routing `/api/*` to the Accounts backend.
- `src/lib/auth.ts`: same-origin browser client for server sessions.
- `src/routes/auth.tsx`: signup/login UI wired to the server session API.
- `src/components/SavedProjects.tsx`: saved channel-project brief UI.
- `tests/backend.test.mjs`: backend security, ownership, persistence, and session tests.
- `RELEASE-ACCOUNTS-AND-PROJECTS.md`: release scope and deployment constraints.
- `.env.example`: non-secret environment-variable template.

## Test result

The recovered backend test suite was run from the extracted preservation bundle with Node.js:
`node --test tests/*.test.mjs`

Result: **3 tests passed, 0 failed**.

This is a source recovery checkpoint, not a claim that the backend is integrated with the current YTG-2 Cloudflare/Nitro deployment or tested on the new Namecheap hosting. Keep it isolated until the final hosting runtime and database persistence are confirmed.
