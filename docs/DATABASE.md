# Database

## MongoDB

The existing `Products` collection and IDs are preserved. Product V2 fields are backward compatible and legacy fields remain available.

## PostgreSQL

Prisma schema:

- `backend/prisma/schema.prisma`

Initial generated migration:

- `backend/prisma/migrations/20261223_kc_v2_initial/migration.sql`

No PostgreSQL migration has been applied.

Local database:

```powershell
docker compose up -d postgres
```
