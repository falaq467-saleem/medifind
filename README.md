# MediFind – Smart Medicine Discovery & Pharmacy Marketplace (Pakistan)

Prototype for Group 2 (NUST): Falaq Saleem, Mayesha Eman, Fatma Ali, Tehreem Fatima.

**Live demo:** https://falaq467-saleem.github.io/medifind/ ([pharmacy portal](https://falaq467-saleem.github.io/medifind/pharmacy.html) · [admin](https://falaq467-saleem.github.io/medifind/admin.html))

## Run locally

Requires [Node.js](https://nodejs.org). Double-click `start.bat`, or:

```
node server.js
```

Then open:

- Customer site: http://localhost:8080/
- Pharmacy portal: http://localhost:8080/pharmacy.html
- Admin (pharmacy verification): http://localhost:8080/admin.html

### Turn on AI reading (prescriptions and license certificates)
1. Run `npm install` once.
2. Copy `.env.example` to `.env` and paste your Anthropic API key after `ANTHROPIC_API_KEY=`.
3. Restart `node server.js`. The console should say `AI prescription reading: ON`.

The key stays on the server and is never sent to the browser. `.env` is listed in `.gitignore`, so it won't be pushed to GitHub. Without a key:
- Prescriptions fall back to basic in-browser OCR (Tesseract.js), which handles printed prescriptions but not handwriting.
- License certificates are only checked by hand on the admin page.

Tip: open the customer site and the pharmacy portal in **two tabs of the same browser**. Orders and questions sent from the customer tab appear in the pharmacy tab right away, with a sound and pop-up. Replies go back the same way.

## Demo accounts

| Who | Login |
|---|---|
| Admin | password `admin@123` (change it on the admin page after logging in) |
| Sample pharmacies | license number below + password `demo1234` |

| Sample pharmacy | Drug sale license number |
|---|---|
| Green Cross Pharmacy | `ICT-DSL-2021-01043` |
| Care Plus Pharmacy | `ICT-DSL-2022-01160` |
| City Health Pharmacy | `ICT-DSL-2023-01277` |
| Sehat Medical Store | `ICT-DSL-2024-01394` |
| Life Line Pharmacy | `ICT-DSL-2021-01511` |
| Rehmat Pharmacy | `ICT-DSL-2022-01628` |
| Al-Noor Pharmacy | `ICT-DSL-2023-01745` |
| MediCare Chemists | `RWP-DSL-2024-01862` |
| Wellness Pharmacy | `ICT-DSL-2021-01979` |
| Family Pharmacy | `RWP-DSL-2022-02096` |

## How a pharmacy gets on MediFind

1. **Register:** the pharmacy enters its details, drug sale license number and expiry date, uploads a photo of the license certificate, and sets a password of at least 8 characters.
2. **Automatic check (when AI is on):** Claude reads the certificate. Registration is blocked if the document isn't a drug sale license or has expired. If the license number or pharmacy name doesn't match what was typed, the pharmacy is warned, and the results are saved for the admin.
3. **Pending:** the pharmacy can log in and set up its stock, but customers can't see it and it can't receive orders.
4. **Admin review:** the admin compares the certificate with the application, confirms the license with the issuing authority (PS&DC Islamabad, or Punjab CDSL / the district drug inspector), ticks both checks, and approves. Applications can also be rejected with a reason, and pharmacies can be suspended or deleted.
5. **Live:** only approved pharmacies with an unexpired license appear in search and on the map, and only they can receive orders. If a license expires, or the pharmacy changes its license details, it is hidden again until re-verified.

Logging in needs the license number and password. Passwords are stored as salted SHA-256 hashes, and login locks for 5 minutes after 5 failed attempts.

## Features

**Customers**
- Search a catalogue of **234 medicines** (about 20 categories) by brand, generic name, strength or form. Typos are tolerated.
- Results list every nearby verified pharmacy that has the medicine, with price, stock, delivery charge, total, distance, and Cheapest / Nearest badges.
- Map of pharmacies colour-coded by availability. Use live GPS, pick an area, or click the map to set your location. Each pharmacy shows on an embedded Google Map, with Google Maps directions.
- Brands with the same active ingredient are shown as alternatives.
- **Prescription upload:** read by Claude AI, or by in-browser OCR when AI is off. You check the list, then pharmacies are ranked by how many of your medicines they have and the cheapest total. You also see the cheapest place to buy each item.
- Order requests (delivery or collection, prescription attached) with live status: Pending, Accepted, Ready / Out for delivery, Completed.
- "Ask pharmacies" for medicines that aren't listed. Pharmacies reply with availability and price.

**Pharmacies**
- License-verified registration and login (see above).
- Add medicines from the catalogue or as new entries. Edit price and stock inline. Bulk upload or download stock as CSV (`brand, generic, strength, form, pack, rx, price, stock`).
- Instant notifications for new orders, questions and verification decisions: toast, sound, desktop alert and badge counts.
- Accept orders (stock is reduced), reject them with a reason, or update their status. View attached prescriptions.
- Dashboard, low-stock list, and profile: shop details, license renewal, password change, and account deletion.

**Admin**
- List of applications with the certificate image, the AI check results, and links to the licensing authorities.
- Approve (only after both checks are ticked), reject, suspend, reinstate, or delete pharmacies.

## Prototype limits (by design)
- All data is sample data and is stored in the browser (`localStorage`). Every check therefore runs in the user's own browser, so a technical user could get around it with the browser developer tools. For a real launch, move `js/store.js` to a server database (e.g. Firebase or Supabase, or an API in `server.js`) so that logins, approvals and order checks happen on the server. The rest of the app only uses the functions in `js/store.js`.
- No public registry is available to look licenses up automatically, so the admin's manual check with the issuing authority is what actually verifies a license.
- OCR reads printed text well. Handwriting is often read wrongly, so the customer always checks and edits the text.
- The AI does not diagnose, recommend medicines or doses, or approve prescriptions. The pharmacy confirms every order.

## Deploy to GitHub Pages
Push this folder to a GitHub repository, then go to **Settings → Pages → Deploy from branch → `main` / root**. No build step is needed.

GitHub Pages only hosts static files, so AI reading doesn't work there. The site automatically falls back to in-browser OCR and manual license review. To get AI reading online, deploy `server.js` to a Node host such as Render or Railway and set `ANTHROPIC_API_KEY` in that host's settings.
