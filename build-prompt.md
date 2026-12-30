# Build prompt: PIC A SPICE HUB

Attach `products.csv` and `design-preview.html` with this prompt. Fill in the [BRACKETS] when you have them; build with visible placeholders until then, and do not launch with any left.

Build a production-ready web app for PIC A SPICE HUB, a spice seller.
Tagline: "Authentic and natural taste of nature". Currency: UGX.
Payment is on delivery. Orders do NOT go through WhatsApp.

## Stack
Astro + one React island + TypeScript (strict) + Tailwind. Zustand with localStorage for the list. Static output for Cloudflare. Orders POST to a Google Apps Script web app that writes to a private Google Sheet and emails [ORDER EMAIL]. Send the POST as text/plain to avoid a CORS preflight. No accounts, no online payment.

## Design
Follow `design-preview.html` (card grid combined with quick order) for layout and behaviour; it is a reference, not production code.
Header: brand, tagline, "Card view / List view" toggle, always-visible search, category chips. Cards: photo, name, pack size, price, stepper. List view: dense rows with the same stepper. Remember the chosen view.
Sticky bottom bar: free-delivery progress, item count and subtotal, opens checkout.
Light theme, mobile first from 360px, tap targets 44px, WCAG AA, reduced motion respected. No invented health claims or reviews.

## Brand and search
Logo [LOGO], deep green on off-white. One indexable page per product with a unique title and description, category pages, sitemap, robots.txt, social share images, Product and LocalBusiness structured data, About page with [LOCATION], [HOURS], [DELIVERY AREAS]. Custom domain [DOMAIN].

## Data
`products.csv` seeds a Products tab: id, name, localName, category, packSize, price (blank = "Price on request"), photo, available. The site reads it at build time and fails on duplicate ids. Pack sizes are not yet known: show a placeholder. Confirm whether almond is flour or seeds.

## Checkout
Name, phone (validate Ugandan formats), delivery area and landmark, note (max 200 characters). Show items, subtotal, delivery fee, total, and "Pay on delivery: cash or mobile money".
Delivery is 5000 when the priced subtotal is under 50000, free at 50000 or more. Keep both numbers in one config place. Covered areas will be specified later: show "Areas outside our zone are quoted by phone".

## Order script
Send only product ids and quantities; recalculate prices from the Products tab, then apply the delivery rule. Validate every field, cap quantities at 99, add a honeypot and rate limit, ignore duplicate submissions, neutralise text starting with = + - @ before writing to the sheet. Orders tab: ref, time, name, phone, area, note, items, subtotal, fee, total, status (new, confirmed, delivered, paid, cancelled). Return success only after the row is saved; then email the business. On failure keep the list and show [BUSINESS PHONE].

## Quality
Tests for totals, the 49999 / 50000 delivery boundary, unpriced items, duplicate and failed submissions. Playwright: search, add, switch view, order, reload. Lighthouse mobile 90+. README for changing prices, redeploying and handling orders.

Build in stages (data and catalogue, list, order, polish). Stop after each and report what was tested.
