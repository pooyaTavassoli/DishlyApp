# DishlyApp Technical and Product Handover

**Updated:** 2026-12-09  
**Scope:** Current repository implementation after the CRUD, ownership, attachment, and UI updates. This is a source review; the app, build, and automated tests were not run.

## 1. Executive Summary

Dishly is a Vue 3 recipe sharing demo. Visitors can browse recipes and see the recipe steps and cook. A person can create an account, sign in, and then create, edit, or delete recipes owned by that account. Recipe photos and PDF files can be attached. Edit and delete permission is enforced by the API, not just hidden in the interface.

The frontend uses Vue and Quasar. Vite serves it during development and proxies `/api` calls to a small Node.js HTTP server. The server seeds an ignored local runtime database (`db.local.json`) from the public sample file (`db.json`); accounts, recipes, and uploads stay in the local file. No external library is required for authentication hashing or file reading. The application is still a local portfolio/demo project: sessions are in memory, files are embedded in JSON, and no deployment, recovery, backup, or test setup exists.

## 2. Product Overview

### Users and journeys

- **Browse:** see a recipe card, cook name, and cooking time; open a detail view for numbered steps and attachments.
- **Visitor preview:** guests see the recipe photo and a blurred preview. The API withholds preparation text and attachments until sign-in; after registration/sign-in the full recipe is loaded and the open recipe detail view is restored.
- **Create account / sign in:** register a cook profile and authenticate with email and password.
- **Create:** submit a recipe name, preparation steps, cooking time, and optional images/PDFs. The server associates it with the signed-in cook.
- **Read:** browse recipes and view image/PDF attachments.
- **Update:** edit only recipes owned by the signed-in cook.
- **Delete:** delete only recipes owned by the signed-in cook, with a confirmation dialog.

Seed recipes remain publicly browseable, but seed users do not have login credentials; those sample recipes cannot be changed through the UI until a data migration/claim flow is designed. New accounts can manage their own recipes.

### Current state

Working behavior is implemented in source for account registration/login, recipe CRUD, ownership checks, cook attribution, and image/PDF attachment handling. The development setup is intended to run two local processes (`npm run server` and `npm run dev`). Automated tests and production deployment are not present, and implementation behavior has not been runtime-verified as part of this handover.

## 3. Technology Stack

| Area | Current implementation |
|---|---|
| Language | JavaScript ES modules, Vue SFC template, CSS |
| Frontend | Vue 3 Composition API and Quasar 2 components |
| Frontend tooling | Vite with Vue and Quasar plugins; GSAP for restrained entrance motion |
| API | Project-authored Node.js HTTP server using built-in `http`, `crypto`, `fs`, and `path` modules |
| Persistence | Public seed in `db.json`; ignored runtime data in `db.local.json` |
| Authentication | Salted scrypt password hashes; signed HTTP-only same-site cookie; in-memory sessions |
| Upload | Browser `FileReader`, data URLs stored in recipe JSON; image/PDF only, size limited |
| Tests / CI | No test, lint, type-check, or CI scripts/configuration found |

`package.json` retains Vue, Quasar, Vite, and their plugins. JSON Server and the unused `git` and `@quasar/extras` dependencies were removed from the direct dependency list. No third-party upload or authentication package was added.

## 4. Application Architecture

```mermaid
flowchart LR
  Browser[Browser]
  App[Vue 3 + Quasar\nsrc/App.vue]
  Vite[Vite dev server]
  API[Node HTTP API\nserver.js :3000]
  Seed[(db.json public sample data)]
  DB[(db.local.json private local data)]
  Assets[public/img\nseed images]
  Browser --> App
  App -->|same-origin /api| Vite
  Vite -->|proxy /api| API
  API --> DB
  Seed -. copied on first start .-> DB
  App -->|/img/...| Assets
```

`src/main.js` mounts the app and installs Quasar. `src/App.vue` contains the current page, forms, client-side state, attachment handling, and API calls. `vite.config.js` proxies `/api` to `127.0.0.1:3000` for development. `server.js` implements account, read, and recipe mutation routes. `db.json` is the public seed; the API initializes `db.local.json` from it and writes all account and recipe changes there. The runtime file is git-ignored to keep personal account fields out of commits. There is no separate router, global state store, service layer, schema/migration tool, or production reverse proxy configuration.

## 5. Features and Functionalities

| Feature | Implementation | Status |
|---|---|---|
| Recipe collection | GET `/api/recipes`; responsive recipe cards, cook attribution, duration | Implemented in source |
| Recipe details | Modal with steps, author, duration, attached image previews and PDF links | Implemented in source |
| Account registration and login | `/api/auth/register`, `/login`, `/me`, `/logout`; password hashed with scrypt | Implemented in source; not runtime-tested |
| Create recipe | POST `/api/recipes`; requires session; server sets owner ID | Implemented in source |
| Update recipe | PATCH `/api/recipes/:id`; server checks owner | Implemented in source |
| Delete recipe | DELETE `/api/recipes/:id`; server checks owner | Implemented in source; UI confirmation included |
| Optional photos and PDF attachments | Profile/recipe photos are only saved when selected; multiple recipe files supported, 5 MB each, 8 MB total | Implemented for small local/demo files |
| Seed records | Six sample cooks and six sample recipes, normalized string user IDs and preparation steps | Browseable; seed accounts have no password/login |

## 6. Frontend Analysis

- `src/App.vue` uses Vue `ref`, `computed`, and `onMounted`; one component still owns page state and most interaction logic.
- The visual design uses a muted cream/green palette, responsive grid, smaller recipe photos, clear actions, and lightweight dialogs.
- Add, edit, and delete actions are visible for the signed-in owner. Other users see recipe content but no edit/delete controls.
- Form handling validates required recipe name and steps, cooking duration, and file type/size at the client. The API also validates these fields.
- API errors render in page and modal contexts; loading and empty collection states are included.
- Images are either static files under `public/img` or data URLs. The first attached image becomes the card image; existing attachments can be removed while editing.
- Remaining maintainability issue: `App.vue` is large and mixes UI, state, attachment conversion, and networking. Splitting it into components/composables would make future work easier.

## 7. Backend Analysis

`server.js` uses Node built-ins; there is no Express or JSON Server. It reads/writes `db.local.json`, parses JSON requests with a 24 MB request cap, validates recipe and attachment fields, and emits JSON responses with status codes. The `server` npm script uses Node watch mode for source edits. The server binds to loopback (`127.0.0.1`) and defaults to port 3000.

Registration validates name/email/password, salts and hashes passwords using scrypt, stores only hash/salt, and creates a random session token. The cookie is HTTP-only and SameSite=Strict, with Secure set when `NODE_ENV=production`. Session tokens are signed using a random process-start secret and sessions are kept in memory, so restarting the API signs users out. Email verification, password reset, account management, lockout/rate limiting, and persistent sessions are not implemented.

Recipe creation derives `userId` from the authenticated session; the client cannot choose an owner. Update/delete compare the recipe owner to the authenticated user and return 401/403 otherwise. Public GET endpoints expose the sample recipe collection and cook profiles.

## 8. Database Documentation

The storage is a JSON file rather than a database engine. `db.json` is the tracked public seed, and `db.local.json` is created from it on first API startup and holds registrations, hashes, recipes, and attachments. The runtime file is excluded by `.gitignore`. There are no foreign-key constraints, indexes, migrations, or transaction support.

```mermaid
erDiagram
  USERS ||--o{ RECIPES : owns
  USERS {
    string id PK
    string firstname
    string lastname
    string email
    string photo
    string passwordSalt
    string passwordHash
  }
  RECIPES {
    string id PK
    string userId FK
    string name
    number duration_of_cooking
    string photo
    string_array preparation
    json attachments
  }
```

`passwordSalt` and `passwordHash` exist only for registered accounts in `db.local.json` and are removed from API user responses by `safeUser()`. Sample users have no login credentials. Recipe ownership is represented by a string `userId`; cook lookup uses that relationship. `photo` is optional for both users and recipes; it is only stored when the user selects a photo. When absent, the interface shows a Dishly placeholder without writing a file path into JSON. Each `attachments` item contains a filename, MIME type, byte size, and data URL.

### Data flows

- Reads: GET `/api/recipes`, `/api/users`, `/api/auth/me`. Guest recipe reads omit `preparation` and `attachments`; signed-in reads include them.
- Account create/login: POST auth endpoint; server writes a user record and sets a cookie.
- Recipe create: POST recipe with validated fields; server supplies generated ID and authenticated `userId`.
- Recipe update: PATCH recipe; server validates updated fields and requires owner session.
- Recipe delete: DELETE recipe; server requires owner session.
- Attachment update: selected browser files become data URLs and are included in the recipe write. This makes `db.local.json` grow with file size; it is intended only for small demos.

## 9. API Documentation

Development API base is `/api` on the Vite origin, proxied to local port 3000.

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/health` | Public | Health response |
| `GET /api/auth/me` | Public/session | Current user or `null` |
| `POST /api/auth/register` | Public | Create account and start session |
| `POST /api/auth/login` | Public | Verify credentials and start session |
| `POST /api/auth/logout` | Session | End current session |
| `GET /api/users` | Public | List public cook profiles, without password hashes |
| `GET /api/recipes` | Public | List recipes |
| `POST /api/recipes` | Session | Create recipe owned by current user |
| `PATCH /api/recipes/:id` | Owner only | Update recipe |
| `PUT /api/recipes/:id` | Owner only | Replace/update recipe fields supported by validator |
| `DELETE /api/recipes/:id` | Owner only | Delete recipe |

Recipe payload requires `name`, non-empty `preparation` array, valid `duration_of_cooking`, and an `attachments` array; `photo` is optional. Files must be JPEG, PNG, GIF, WebP, or PDF; each is limited to 5 MB and total attachments to 8 MB. HTTP errors return `{ error: string }`.

## 10. Authentication and Security

- Passwords are never stored as plaintext; scrypt hashes use a per-user random salt.
- Authentication uses a random, signed, HTTP-only, SameSite=Strict cookie. Session records are in-memory and expire after 24 hours of inactivity.
- API mutation handlers enforce ownership. Hiding buttons in the UI is only a usability layer; the server repeats the permission check.
- API responses omit account email and password hash/salt. Passwords have a 10-character minimum and registration checks email shape and uniqueness.
- Attachments are constrained by MIME and size and bounded request size. Data remains in git-ignored local `db.local.json`.
- Limitations: no HTTPS termination/deployment config, email verification, password recovery, rate limiting, persistent sessions, backup, or anti-abuse controls. MIME type is based on the submitted file metadata; production upload handling should inspect file contents and store objects outside the JSON database.

## 11. Code Quality Audit

### Fixed in this update

- Cook lookup now uses recipe `userId`; seed IDs are consistent strings.
- Recipe creation assigns ownership from the signed-in session.
- Profile and recipe photo fields are omitted when no photo is selected; the UI uses a local Dishly placeholder.
- Guest recipe responses no longer include instructions or attachment contents.
- Edit and delete are both UI-gated and API-enforced for recipe owners.
- Create form no longer contains a misleading second submit button.
- Recipe steps remain separate through edit; duration is included.
- Image and PDF attachments are actually stored and displayed/downloaded.
- Empty seed records and malformed combined curry preparation were cleaned up.
- API errors, loading/empty states, and delete confirmation were added.
- The direct JSON Server API and unused direct packages were removed.
- Guest API responses withhold recipe text/attachments; optional photos stay absent from JSON when not selected.
- A minimal Dishly SVG mark, reduced-motion-aware GSAP entrance, floating sparkle, and card-hover effects, and an informational footer were added.

### Remaining concerns

**Medium:** `db.local.json` is not safe for concurrent multi-process writes and has no transactional guarantees. Sessions disappear when the server restarts. Base64 file storage inflates JSON and is not appropriate for larger uploads. Sample recipes have no corresponding login credentials.

**Low:** `App.vue` is still monolithic; automated tests, linting, formatting, and CI are absent. User profile photo editing is not included. No recipe search or filtering exists.

No critical vulnerability was confirmed by source review. This is not a production security audit; the app is intended for local portfolio demonstration.

## 12. Development Status

### Implemented in source

- Recipe list/detail; cook attribution; account registration and sign-in; ownership-aware recipe create/read/update/delete; photo/PDF attachments; basic validation and request error handling; local Node API and Vite proxy.

### Partial or missing

- Existing seed cooks cannot authenticate; account claiming/migration is absent.
- Profile image editing, password recovery/verification, attachment content scanning, and production storage are absent.
- Tests, CI, deployment, backup/restore, monitoring, and API schema docs are absent.

## 13. Technical Debt and Known Issues

- JSON file persistence is suitable for the demo only; concurrent writes can race and attachment data expands the file.
- In-memory sessions are invalidated by API process restarts.
- The backend is local-only and the Vite proxy applies only in development; production hosting/reverse proxy configuration is not provided.
- Existing sample recipe owners cannot sign in, so those records are intentionally read-only in the current account model.
- No automated runtime verification has been performed for this update.

## 14. Recommendations

### Critical before public deployment

1. Move persistence to a database with transactions and unique email constraints.
2. Move attachments to object/file storage with content inspection, size quotas, and database references.
3. Configure HTTPS, production session secrets, persistent sessions, rate limits, email verification/recovery, and operational backups.

### Short term

1. Add automated tests for auth, owner/non-owner mutation, recipe validation, and image/PDF CRUD round trips.
2. Decide whether seed recipes should be claimable, migrated to demo accounts, or kept read-only.
3. Keep the attachment removal interaction covered by the file CRUD checks and document limits in the form.

### Medium term

1. Split `App.vue` into recipe cards, recipe detail, auth, and recipe form components; isolate API calls in a client module.
2. Add lint/format/type-check scripts and CI build/test steps.
3. Add search/filtering and richer recipe fields (ingredients, servings, categories) if supported by portfolio/product goals.

### Long term

1. Add deployment, migration, monitoring, backup/restore, and a documented release process.
2. Improve cook profiles and accessibility after validating the desired user experience.

## 15. Prioritized Roadmap

| Priority | Deliverable | Completion evidence |
|---|---|---|
| P0 | Exercise account and ownership flows in a browser | Owner can CRUD own recipe; second account and signed-out visitor receive 401/403 on mutations |
| P0 | Exercise image/PDF attachments within limits | Photo appears on card; PDF opens/downloads; oversize/type errors are visible |
| P1 | Add automated tests and CI | Auth, CRUD, ownership, and file validation run on every change |
| P1 | Resolve seeded recipe ownership experience | Seed data policy and migration/claim behavior documented and implemented |
| P2 | Refactor frontend and add API schema | Smaller components; typed/documented request and response contract |
| P3 | Replace JSON storage for real deployment | Database, external attachment storage, durable sessions, HTTPS, backups, monitoring |

## Source Map

- `src/App.vue` — frontend screens, state, CRUD actions, auth forms, attachment selection, details, and styling.
- `src/main.js` — Vue/Quasar bootstrap.
- `server.js` — local Node API, auth/session logic, ownership checks, validation, and JSON persistence.
- `db.json` — public seed users and recipes.
- `db.local.json` — ignored local runtime data with registered accounts and uploads; created from the seed on first start.
- `vite.config.js` — Vite plugins and `/api` development proxy.
- `package.json` / `package-lock.json` — scripts and dependencies.
- `README.md` — current setup and usage instructions.
- `index.html` — document entry and app mount point.
