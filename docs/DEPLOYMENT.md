# Deployment

- Frontend: Netlify or compatible static hosting
- Backend: Render or compatible Node host
- MongoDB: MongoDB Atlas
- PostgreSQL: managed PostgreSQL
- Images: Cloudinary

Do not use localhost in production frontend environment variables. Configure `VITE_API_URL`, `VITE_PUBLIC_SITE_URL`, `VITE_WHATSAPP_NUMBER`, and approved origin values. PostgreSQL migration and business cutover require explicit owner approval.
