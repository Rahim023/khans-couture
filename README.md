# Khan's Couture

Khan's Couture is a React/Vite and Node/Express retail management and fashion commerce application for showroom, WhatsApp and custom-couture workflows.

## Technology

- React 18, Vite, Tailwind CSS
- Express.js, Mongoose and MongoDB Atlas
- PostgreSQL and Prisma 6
- JWT, bcryptjs, Cloudinary and Nodemailer

## Local development

```powershell
cd frontend
npm install
npm run dev
```

```powershell
cd backend
npm install
npm start
```

MongoDB database writes must be reviewed. The Product V2 migration dry-run command is:

```powershell
cd backend
node scripts/migrateProductsV2.js --dry-run
```

Do not run `--apply` without an approved review of the development database.
