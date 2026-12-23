# Production checklist

- [ ] Set a strong backend `JWT_SECRET`.
- [ ] Restrict `ALLOWED_ORIGINS` to the deployed Netlify domain.
- [ ] Set canonical `VITE_API_URL`.
- [ ] Configure MongoDB Atlas network access.
- [ ] Configure PostgreSQL and run reviewed migrations.
- [ ] Configure SMTP only with approved credentials.
- [ ] Configure Cloudinary external storage.
- [ ] Set the reviewed WhatsApp number.
- [ ] Set the public site URL.
- [ ] Verify `/api/health` and `/api/ready`.
- [ ] Verify direct refresh routes on Netlify.
- [ ] Review the demo-product ID manifest.
- [ ] Confirm no demonstration products are published.
- [ ] Do not enable POS or inventory cutover without reconciliation.
- [ ] No deployment or migration is authorized by this document alone.
