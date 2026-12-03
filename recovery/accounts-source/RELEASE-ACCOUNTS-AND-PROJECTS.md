# Tube Generator: accounts and saved projects

This is the first functional backend release built on the supplied FACELESS prototype. It is a private beta foundation, not the completed video automation service. The original uploaded ZIP was left unchanged.

## Working in this release

- Email/password signup and login using server-side scrypt password hashes.
- HttpOnly, SameSite session cookies; Secure in production. Seven-day expiry; logout revokes the session in SQLite.
- Same-origin checks on writes, request-size limits and persistent authentication rate limits.
- Private, server-stored channel project briefs with name, niche and description.
- List, reopen and edit projects across sessions; version checks prevent stale edits.
- Each API operation checks ownership. A browser-only login flag cannot grant API access.
- Existing interface and demo flows preserved with an explicit private-beta status banner.

## Not implemented

Live niche research, AI calls, rendered videos, YouTube authorization/upload, real Guardian metrics, payments, billing credits, email verification, password recovery, and production deployment. Existing browser demo video/playlist records are not migrated into real projects. Projects are briefs only and are not wired into the simulated production tools yet.

## Runtime

Node.js 22.13+ with persistent writable local disk is required (Node 24 also tested). SQLite uses Node's built-in node:sqlite. This release explicitly builds for Nitro's node-server preset, not Cloudflare Workers or static-only hosting. Do not publish the source or SQLite directory as static website content. Do not copy over another application's root.

Development:

    npm ci
    npm run dev

Registration is open by default in development. Production requires TG_PUBLIC_URL set to your exact HTTPS origin, TG_DATABASE_PATH pointing outside the public web directory, and NODE_ENV=production. Registration is closed unless TG_SIGNUP_ENABLED=true. Enable it only for invited beta users, then close it again. Never put service secrets in VITE_* variables.

Build and run:

    npm run typecheck
    npm test
    npm run build
    npm start

The runnable Node server is .output/server/index.mjs; generated public assets are .output/public. Rebuild after source changes. Hosting must route requests to the Node server, including /api routes. Use HTTPS in production. Do not enable real users until the target-host session, signup, project persistence, backup and restart checks pass.

## Data and recovery

The default development database is ./data/tube-generator.sqlite. A production absolute TG_DATABASE_PATH is strongly recommended. Keep the SQLite database and WAL sidecars private; back up using a consistent SQLite backup procedure or stop the service before copying the complete data directory. No email verification or password reset is implemented yet: beta users must retain their passwords. There is no administration or account recovery UI.

## Architecture

server/backend.mjs owns the database and JSON API. src/server.ts passes /api/* requests to that backend before normal TanStack handling. src/lib/auth.ts uses cookies and the session endpoint. SavedProjects is mounted on the existing dashboard.

The API has no paid providers and does not make external API calls. No paid API credits were used for this release.
