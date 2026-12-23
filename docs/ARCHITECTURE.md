# Architecture

The application uses a modular monolith:

- MongoDB owns catalogue content, users and existing website content.
- PostgreSQL owns inventory, sales, payments, purchases, tailoring, loyalty and audit data.
- MongoDB product IDs remain stable and are linked to PostgreSQL by `ProductReference.sourceType` and `sourceId`.
- WhatsApp is an enquiry channel, not an automated sale or payment system.
- The public catalogue excludes demonstration, draft and archived products.
