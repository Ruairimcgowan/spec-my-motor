# SpecMyMotor

**Spec it like new. Find it used.**

Find a used car by exact factory spec — model, trim, colour, wheels, packs and individual
options — and get an alert the moment one is listed. Starting market: Northern Ireland,
premium brands.

See [`docs/PLAN.md`](docs/PLAN.md) for the product plan and [`CLAUDE.md`](CLAUDE.md) for the
rules the code follows.

## Getting started

You need Node.js 22+ and Postgres 16 (either installed locally, or via Docker).

```bash
npm install
cp .env.example .env          # then edit values if needed
docker compose up -d          # skip if you run Postgres yourself
npm run db:migrate
npm run db:seed
npm run dev                   # http://localhost:3000
```

## Useful commands

| Command                                                 | What it does                                         |
| ------------------------------------------------------- | ---------------------------------------------------- |
| `npm run dev`                                           | Run the site locally                                 |
| `npm test`                                              | Run all tests (needs the test database from `.env`)  |
| `npm run db:reset`                                      | Wipe, migrate and re-seed the dev database           |
| `npm run db:generate`                                   | Create a migration after changing `src/db/schema.ts` |
| `npm run lint` / `npm run typecheck` / `npm run format` | Code checks                                          |
