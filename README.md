# Dishly

Dishly is a small recipe sharing app built with Vue 3, Quasar, and a Node.js API. It demonstrates recipe CRUD, account sign-in, cook ownership, and image/PDF attachments.
<img width="1882" height="1097" alt="image" src="https://github.com/user-attachments/assets/34bc606e-4721-4ada-9b19-8737c919a01d" />
<img width="1875" height="1077" alt="image" src="https://github.com/user-attachments/assets/726dca9f-0286-45da-8007-c52c5a342380" />




## Run locally

Use Node.js 20.19+ or 22.12+ (required by the installed Vite version) and npm.

```sh
npm install
```

Start the API in one terminal:

```sh
npm run server
```

Start the Vue app in another terminal:

```sh
npm run dev
```

Open the local URL printed by Vite. The Vite development server forwards `/api` requests to the local API at `127.0.0.1:3000`.

## What you can do

- Browse recipe cards and open each recipe's instructions and cook details.
- Create an account and sign in.
- Add an optional profile photo when registering; accounts without one stay photo-free.
- Create, edit, and delete your own recipes. The server checks recipe ownership for every edit and delete.
- Attach image files and PDFs to a recipe. The first attached image is used as the recipe card photo; without an image, no `photo` field is saved. Each file is limited to 5 MB; all attachments together are limited to 8 MB.
- View or download attached PDFs and view attached images in recipe details.
- Visitors see recipe photos with blurred preview text. The API withholds full instructions and attachments until sign-in.
- Gentle GSAP entrance, floating sparkle, and springy card-hover animations respect the operating system's reduced-motion preference.
- A multi-column footer includes navigation, platform links, local-data information, and a dynamic copyright year.

## Data and implementation notes

- `db.json` contains the public sample cooks and recipes. On first API start, the server copies it into `db.local.json`; all sign-ups, passwords, recipes, and uploaded data stay in that ignored local file.
- `server.js` is a small API built with Node's built-in HTTP and crypto modules. No extra upload library is required.
- Passwords are stored as salted scrypt hashes. API profile responses omit email and password hash/salt. Session cookies are HTTP-only and same-site; sessions are held in memory and reset when the API restarts.
- Uploaded attachments are stored as data URLs in `db.local.json`. This keeps the demo self-contained, but it is intended for small local/demo use rather than large files or production-scale storage.
- Existing sample cooks have no login credentials. Create an account to add and manage your own recipes; the seeded recipes remain browseable. Photos are optional for both profiles and recipes.
- `db.local.json` is excluded from Git so account emails, password hashes, and private recipe uploads are not committed with the public seed.

## Scripts

- `npm run dev` — start Vite.
- `npm run server` — start the local API on port 3000 (or `PORT` if set); restarts when server source changes.
- `npm run build` — build the frontend.
- `npm run preview` — preview a frontend build.
## Copyright
## Copyright

Copyright (c) 2026 DishlyApp. All rights reserved.

This project and its source code are proprietary. No permission is granted to use, copy, modify, distribute, or commercialize this software without prior written permission from the copyright holder.
