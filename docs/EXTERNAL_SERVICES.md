# External services

## MongoDB Atlas

Set `MONGO_URL` to the development or production Atlas connection string. The original database must never be modified during development.

## PostgreSQL

Set `DATABASE_URL` for application operations. For pooled providers, configure the pooled URL as `DATABASE_URL` and retain a direct URL only for migrations if the provider requires one.

## SMTP

The application uses Nodemailer for transactional email. Configure:

- `EMAIL_HOST`
- `EMAIL_PORT`
- `EMAIL_SECURE`
- `EMAIL_USER`
- `EMAIL_PASS`
- `EMAIL_FROM`
- `ADMIN_NOTIFICATION_EMAIL`

Automated external sending must be tested only with approved test accounts.

## Cloudinary

Set the Cloudinary credentials in backend environment variables. Uploaded files should remain outside the server filesystem.

## WhatsApp

Set `VITE_WHATSAPP_NUMBER` and `VITE_PUBLIC_SITE_URL`. Click-to-chat opens an enquiry and does not confirm or create a sale.
