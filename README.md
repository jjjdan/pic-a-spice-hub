# PIC A SPICE HUB

Astro storefront with a React catalogue/admin interface, Vercel server functions, and Neon Postgres. Customers pay on delivery; the site does not send customers to WhatsApp.

## What is included

- Searchable, category-filtered catalogue with persistent card/list selection and basket.
- Product and category pages that read the live Neon catalogue, including prices and promotions changed in `/admin/`.
- Delivery is UGX 5,000 for the customer-selected Mukono/Seeta local zone (around 10 km from Mukono Town Centre); customers outside that zone can choose an approximate YellowBIRD Zone 2 distance band or submit without knowing the distance and have staff confirm the fee. Free delivery applies in covered areas from UGX 100,000.
- No paid map API is required. Customers who aren't sure of their distance can submit without guessing; the order stays flagged until staff confirms the fee with them.
- Orders are priced again on the server from the current database, saved with a unique idempotency key, and managed in the admin.
- Password-protected administration for products/prices/photos, promotions, order status, complaints/handling notes, customer-review moderation, and anonymous visit/sales analytics.
- Customer complaints and product reviews are private until submitted; reviews require admin approval before appearing publicly.
- Rate-limited public forms, honeypot fields, server-side Ugandan phone validation, a signed HTTP-only admin cookie, and request validation.

The app's first admin login and dynamic database pages require the deployment setup below. No database or hosting credentials are included in this project.

## Run locally

Use Node.js 22.9 or newer.

```sh
npm install
npm run dev
```

The catalogue displays its CSV seed data if the local database is not configured. Live prices, admin actions, and order submission require a Neon database and the environment variables below.

## Vercel + Neon setup

1. Create a Neon Postgres database and a Vercel project connected to this repository.
2. Copy `.env.example` to `.env` for local work. Add the Neon connection string as `DATABASE_URL`; keep it private.
3. Generate an admin password and a random `ADMIN_SESSION_SECRET` (at least 32 characters). Set them in local environment variables and in the Vercel project settings. Do not commit `.env`.
4. In the Neon SQL editor, run [`migrations/001_initial.sql`](./migrations/001_initial.sql). For an existing database, also run [`migrations/002_delivery_fee_confirmation.sql`](./migrations/002_delivery_fee_confirmation.sql) before deploying; this adds the flag used to track orders awaiting a delivery-fee confirmation.
5. Seed the initial catalogue once:

   ```sh
   npm run db:seed
   ```

   This inserts missing products from `products.csv` and intentionally does not overwrite existing records. After initial setup, change prices/products in `/admin/` so admin edits are not replaced by a seed.
6. Set `SITE_URL` to the final HTTPS site origin (for example `https://shop.example.com`) and redeploy. This enables canonical links, the absolute social-share image, `/robots.txt`, and `/sitemap.xml`.
7. Set `ORDER_EMAIL`, `FROM_EMAIL`, and `RESEND_API_KEY` to enable order-notification email using Resend. Orders are still saved in Neon if email settings are absent or a notification provider is temporarily unavailable; check the admin Orders section.
8. Configure a custom domain and test an order, email delivery, admin login, photo upload, and complaint handling before launch.

### Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes for database features | Neon Postgres connection string |
| `ADMIN_PASSWORD` | Yes for sign-in | Admin password; use a long, unique secret |
| `ADMIN_SESSION_SECRET` | Yes | Random signing/rate-limit secret, minimum 32 characters |
| `SITE_URL` | Yes for canonical links and sitemap | Final public HTTPS origin, without a trailing slash |
| `ORDER_EMAIL` | For order email | Store inbox |
| `FROM_EMAIL` | For order email | Verified sender address from your mail provider |
| `RESEND_API_KEY` | For order email | Resend API key |

Customers choose either the Mukono/Seeta local zone (about 10 km from Mukono Town Centre) or an approximate distance band from the YellowBIRD Zone 2 rate table ([published rates](https://yellowbird.mobi/quote)). If customers don't know their distance, they can submit the order with the delivery fee pending; staff should contact them and save the confirmed fee in Admin → Orders before dispatch. Pending-fee orders are clearly marked in the admin and order email. Orders of UGX 100,000 or more receive free delivery in covered areas. These benchmark rates may not match the shop's own rider costs.

Use your deployment provider's secret/environment-variable settings for production. Do not put credentials in frontend variables, source files, screenshots, or chat.

## Admin operations

Open `/admin/` and sign in. The signed admin session lasts one hour; reopening `/admin/` during that hour reuses the active session, then requires the password again after expiry. Product IDs use lowercase letters, digits, and hyphens; keep them stable after launch because they appear in product URLs and historical orders. Blank price means “Price on request.” Product images are resized to WebP in the browser before storage in Neon.

Promotions can be a storewide/product banner, a percentage discount (up to 90%), or both. The most generous currently active matching discount is used, and the server recalculates the order total when an order is submitted. Start/end times are interpreted as UTC by the server.

Orders remain pay-on-delivery orders. Update their status as staff handle them. Complaints have private internal handling notes; submitted reviews remain hidden until approved.

Visit analytics use an anonymous browser-tab ID kept in `sessionStorage`; no IP address is saved. Repeat views of the same path are counted once per 30 minutes per tab session. The dashboard also reports order counts, paid/delivered sales, open complaints, pending reviews, and best-selling products for the last 30 days.

### Android admin app

The Android app opens only the hosted `/admin/` dashboard; the customer storefront is not bundled into the app. It requires an internet connection and the same admin password as the website. Login remains protected by the server's signed, HTTP-only session cookie. Do not put admin passwords or deployment secrets in the Android project.

Build the installable debug APK on Windows with Android Studio's Android SDK installed and `ANDROID_HOME` set to its SDK folder:

```sh
npm run android:apk
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Share this file with the store administrator to install it on an Android phone. This debug APK is suitable for direct installation/testing; publishing through Google Play requires a separately signed release build.

## Product CSV

`products.csv` is the initial seed source with columns `id,name,localName,category,packSize,price,photo,available`. It is parsed and validated at build time; a malformed row or duplicate ID fails the build. After seeding, the admin/database is authoritative so regular builds do not reset edited prices.

All seed pack sizes and photo paths are blank; the storefront uses an explicit “Pack size to be confirmed” placeholder. Six seed items have no price and therefore cannot be checked out until a price is confirmed. Confirm whether the almond product is flour or seeds before launch.

## Commands

```sh
npm run dev
npm run check
npm test
npm run build
npm run preview
npm run db:seed
```

## Hosting note

This deployment uses Vercel for the Astro site and server endpoints, and Neon for Postgres. Render is not needed for the current request/response workload; it can be added later for a dedicated background worker if order volume or scheduled jobs justify it.
