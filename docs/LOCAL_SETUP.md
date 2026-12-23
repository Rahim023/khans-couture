# Local setup

## Prerequisites

- Node.js 22
- npm
- MongoDB Atlas or local MongoDB
- Docker Desktop for optional local PostgreSQL

## Frontend

```powershell
cd frontend
npm install
copy .env.example .env
npm run dev
```

## Backend

```powershell
cd backend
npm install
copy .env.example .env
npm start
```

Configure real secrets only in the local `.env` files. Never commit them.

## PostgreSQL

```powershell
docker compose up -d postgres
cd backend
npx prisma generate
npx prisma migrate deploy
```

Do not apply a PostgreSQL migration to a business database until the cutover is approved.
