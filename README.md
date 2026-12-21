# shorten

URL shortener: counter + Base62 codes (6 chars, starting at ID 916132832,
scrambled with a keyed permutation so codes are not guessable),
Postgres as the single source of truth, Redis as a cache.

One image, two services. `MODE` picks the routes a container serves:

| MODE       | Routes                 |
|------------|------------------------|
| `write`    | `POST /api/v1/urls`    |
| `redirect` | `GET /:code`           |
| `all`      | both (local dev only)  |

## Run locally

```bash
docker compose up -d --build     # nginx :8080 -> write + redirect, postgres, redis

curl -X POST localhost:8080/api/v1/urls \
  -H 'Content-Type: application/json' \
  -d '{"url":"https://example.com", "alias":"optional-7plus"}'

curl -i localhost:8080/100000
```

## Develop / test

```bash
npm install
npm test             # unit tests
npm run typecheck
```

## Config (env vars)

| Var | Used by | Notes |
|---|---|---|
| `MODE` | all | `write` \| `redirect` \| `all` |
| `DATABASE_URL` | all | Postgres connection string |
| `REDIS_URL` | all | Redis is fail-open: if it is down, requests go to Postgres |
| `BASE_URL` | write | Public origin used in `short_url` |
| `URL_SCANNER` | write | `noop` \| `webrisk` (needs `WEB_RISK_API_KEY`) |
| `ID_BLOCK_SIZE` | write | Must equal `url_id_seq` `INCREMENT BY` (1000); checked at startup |
| `ID_SCRAMBLE_KEY` | write | Secret for scrambling IDs into codes. Never change it once codes exist, or new codes can collide with old ones |
| `PORT` | all | Default 8080 (Cloud Run sets it) |

Migrations: `node dist/migrate.js` (the `migrate` service runs it in compose).

## Deploy

GCP via Terraform and Cloud Build: see [infra/README.md](infra/README.md).
