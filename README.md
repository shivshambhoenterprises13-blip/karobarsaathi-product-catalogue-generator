# KarobarSaathi — Product Catalogue Generator

A free, fully offline, single-page tool that lets a small business build a
professional product catalogue in the browser — no signup, no server, no
tracking, no paid APIs.

## Run it

Open `index.html` directly in any modern browser (double-click works), or
serve the folder:

```
cd product-catalogue-generator
py -m http.server 8000
# → http://localhost:8000
```

Everything runs client-side. Internet is only needed for the optional
"Share on WhatsApp" link (wa.me).

## Features

### Catalogue content
- **Products**: name (required), SKU, category, price, compare-at price,
  description, free-form specification key/value rows, product image.
- **Multiple products & categories** — products group automatically under
  their category headings in the preview.
- **Business details**: name, phone/WhatsApp, email, address, logo upload.
- **Product images**: local file → resized client-side (max 800px, JPEG) →
  stored as a data URL. Never leaves the browser.

### Layouts & display
- 4 layouts: **Product cards**, **Compact grid**, **List view**,
  **Printable flyer**.
- Currency: INR (₹), USD ($), EUR (€) via `Intl.NumberFormat`.
- Tax display: prices only / "incl. GST x%" / "+ GST x% = total".
- Custom **accent colour** (picker + hex, with reset to brand `#176B78`).
- Toggles: show/hide SKU, specs, descriptions.
- Brand palette: accent `#176B78`, background `#F5F8FC`, system fonts,
  mobile-first responsive UI.

### Editing
- Add / edit / delete products; **reorder with ↑ / ↓**.
- **Draft autosave** to `localStorage` (debounced); survives reloads.
- **Export / Import** the whole catalogue as JSON; **Clear** with confirm.

### Sharing & output
- **Print / Save as PDF** via `window.print()` with a dedicated print
  stylesheet (`@media print`) that hides all editor chrome.
- **Share on WhatsApp**: builds a plain-text catalogue summary, copies it
  to the clipboard, and opens `wa.me/?text=…`.
- **Copy text summary** for pasting anywhere.

### Description suggestions (safe by design)
- "Suggest from my details" assembles a draft description **only** from
  fields the user typed (name, category, SKU, spec rows, business name).
- It never invents specifications, materials, certifications, or claims —
  the output is a labelled list of exactly what was entered.

## Files

| File | Purpose |
|------|---------|
| `index.html` | App shell & markup |
| `style.css` | Light premium theme + print stylesheet |
| `app.js` | All logic (state, render, share, storage) |
| `README.md` | This file |
| `tests.md` | Manual test checklist |
| `wp-plugin/karobarsaathi-product-catalogue/karobarsaathi-product-catalogue.php` | WordPress plugin (shortcode `[ks-product-catalogue]`) |

## Privacy

- 100% client-side. No network calls except the optional wa.me share link.
- No analytics, cookies, login, or accounts.
- Data lives in `localStorage` on the user's own device.

## WordPress plugin

See `wp-plugin/karobarsaathi-product-catalogue/` — a simplified standalone
version exposing `[ks-product-catalogue]` (business name + products entered
as `Name | SKU | Price | Category | Description` lines, live preview,
print button). Dev only — not submitted to the WP.org repo.

## Premium upgrade (in-tool checkout)

The standalone tool ships with a **free tier** and an optional **Premium** plan
(`PREMIUM` constant near the top of `app.js` — currently **₹99/month**,
configurable).

- **Free tier:** full catalogue editing, preview and 3 counted share/export
  actions per day (JSON export, print/PDF, copy-text, WhatsApp share) tracked
  via a localStorage counter (`ks_premium_use_product-catalogue-generator`,
  resets daily). Default look (cards layout, prices-only, default accent) is
  always free.
- **Premium-only features:** custom accent colour, GST display options
  (incl. GST / add GST on top) and the printable flyer layout — clicking them
  on the free tier opens the upgrade panel.
- **Premium:** unlimited exports/shares plus the premium display options. A
  floating "Unlock Premium" button opens an in-tool panel.
- **Payment flow:** *Pay Now* → `POST https://karobarsaathi.co.in/api/tools/order`
  `{tool:'product-catalogue-generator'}` → Razorpay `checkout.js` (loaded
  lazily on click only) → on payment success `POST .../api/tools/verify` →
  license token stored in localStorage
  (`ks_premium_product-catalogue-generator`) and premium UI unlocks.
- **Fail-safe:** if the API endpoints don't exist yet or verification is
  pending, the tool shows *"Premium checkout is being activated — please try
  again later or visit karobarsaathi.co.in"* and never fakes a successful
  unlock. **Checkout requires the live karobarsaathi.co.in site API — it will
  not work against a purely static/GitHub Pages deploy until those endpoints
  exist.**
- No tracking; the only network calls are the two checkout API calls and the
  Razorpay script, and only when the user clicks Pay Now.
