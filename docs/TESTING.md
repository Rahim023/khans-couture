# Testing

Backend:

```powershell
cd backend
npm test
node --test tests/product-v2.test.js
```

Frontend:

```powershell
cd frontend
npm run build
```

External email, Cloudinary, WhatsApp and PostgreSQL operations must be mocked or explicitly configured before integration tests.
