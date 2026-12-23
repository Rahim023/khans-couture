# API

Primary frontend API configuration is `VITE_API_URL`. `VITE_API_BASE` remains a compatibility fallback.

Existing route groups:

- `/api/auth`
- `/api/products`
- `/api/signatures`
- `/api/cart`
- `/api/wishlist`
- `/api/custom-orders`
- `/api/admin`
- `/api/orders`
- `/api/discover`
- `/api/assets`

Public product responses preserve legacy fields and add normalized V2 fields.
