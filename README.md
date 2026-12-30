# Gamerchant Classic

A browser-based multiplayer implementation of the Classic gem-trading game. Independent Gamerchant branding and interface.

## Features
- 2–4 player invite rooms with six-character codes and shareable URLs
- Host controls and optional computer merchants
- Three-tier development-card market and noble tiles
- Token bank, token-taking rules, card reservation and gold wildcards
- Card purchases using discounts and wildcards
- Automatic noble visits and choice when multiple nobles qualify
- 15-point final-round rule and tie-break by fewest purchased cards
- Live room updates using Server-Sent Events
- Optional PostgreSQL persistence using DATABASE_URL; local JSON persistence otherwise

## Run locally
Requires Node.js 20+.

```sh
npm install
npm start
```

Open http://localhost:8080.

## Tests
```sh
npm test
```

## Deployment
Deploy as a Node web service with `npm install` and `npm start`. Set `DATABASE_URL` to a PostgreSQL connection string for durable room/session storage. Keep database credentials in the hosting provider's secret environment settings.
