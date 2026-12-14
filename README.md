# MessMate · Campus meals with a monthly budget

[**Open the live demo**](https://swiggy-hackathon-2026.vercel.app) · [Email login](https://swiggy-hackathon-2026.vercel.app/login?method=email) · [Phone demo](https://swiggy-hackathon-2026.vercel.app/login?method=phone) · [Try a meal](https://swiggy-hackathon-2026.vercel.app/subscribe) · [Operations](https://swiggy-hackathon-2026.vercel.app/admin)

**Swiggy Food for Thought 2.0 · Independent student prototype**

A hostel student has paid for dinner at the mess but expects to miss it after class. What can they get nearby, how much of their monthly food budget will remain, and what happens if plans change again?

MessMate lets the student compare meals, reserve credit and collect at a shared pickup point. A staff scan turns the reservation into a sale exactly once. The restaurant sees collected orders and can record costs and discarded food for that day.

> **Demo boundary** · The localhost developer flow uses Swiggy for phone verification and read-only Food discovery. The public domain awaits Swiggy approval and uses a sample phone, an on-screen code and campus meals. No SMS is sent. The monthly credit, order tracking, pickup settlement and reporting are simulations. No payment is collected and no Swiggy order is placed. The public demo uses one browser profile for every role.

### Sign-in options

The login page offers **Phone** and **Email**. On the public site, email is selected while Swiggy approval is pending. Use email and password for a saved Supabase profile. The phone demo uses a sample number and grants no account access.

On localhost or an approved deployment, select Phone to open Swiggy’s verification page for menu access. If the initial connection fails or times out, MessMate opens the email form. Email sign-in cannot authorize Swiggy menu access.

## Review the experience in two minutes

| Step | What to try | What to check |
| --- | --- | --- |
| 1 · Discover | [Try the phone demo](https://swiggy-hackathon-2026.vercel.app/login?method=phone) using the displayed sample code, or [skip to campus examples](https://swiggy-hackathon-2026.vercel.app/subscribe) | On localhost, connect Swiggy to search by college, area, current location or saved address. The example menu works without OAuth. |
| 2 · Reserve | Select ₹2,499 and reserve one ₹100 Idli Vada Combo from the example menu | ₹2,499 balance, ₹100 held and ₹2,399 available. Check the meal count before booking. |
| 3 · Track | Open [My orders](https://swiggy-hackathon-2026.vercel.app/orders), wait about 15 seconds and copy the pickup code | The QR appears only at the ready stage. Try cancellation on a separate reservation. |
| 4 · Collect | In another tab of the **same browser**, open the [demo dashboard](https://swiggy-hackathon-2026.vercel.app/admin), then [Scan pickup](https://swiggy-hackathon-2026.vercel.app/partner/delivery). Paste the code and verify twice. | The first scan settles ₹100. The second warns staff against another handoff. Held credit returns to zero. |
| 5 · Reconcile | Refresh the dashboard. Select the kitchen and record costs and waste for the pickup date. Switch between weekly and monthly views. | A collected order adds to sales. A cancelled order does not. Missing cost entries keep profit pending. |

To inspect a single kitchen, generate its manager key in the admin demo and use it at [Restaurant sales](https://swiggy-hackathon-2026.vercel.app/partner/sales). A separate delivery key can only verify that kitchen’s pickups. Generating a replacement revokes the previous key. These demo roles share the current browser’s sample data.

## Business case · 70%

### 1. Campus insight

The research question in Balapur, Hyderabad was how often hostel students pay twice for a meal occasion. A compulsory mess fee can remain payable even when a student buys dinner elsewhere. A cheaper alternative only helps if it reduces **total food spend** or gives students enough flexibility to justify the extra cost.

The team collected hostel observations, student feedback and restaurant quotations. The design reflects two constraints from that work.

| Constraint | Product decision | What a pilot must establish |
| --- | --- | --- |
| Students need predictable spend when schedules change | Show remaining credit and meals at the selected price. Release cancelled or expired holds. | Compare total weekly spend, including mess fees, against each student’s baseline. |
| Kitchens quote different rates for recurring volumes and packaging | Allow kitchen-specific discounts, consolidated pickup and daily cost entry. | Obtain a written all-in quote per volume tier and a minimum committed headcount. |

Raw responses, contact details and commercial quotes stay private. Hostel occupancy, survey participation and paying customers are different denominators. Campus examples are illustrative and do not imply a signed partnership.

### 2. Student value and limits

A ₹2,499 plan funds **24 meals at ₹100**, **29 at ₹85**, or **7 at ₹349**. To cover 30 meals without a top-up, the average all-in price must be at most **₹83.30**. This makes a volume agreement and pickup density central to the proposal. A prepaid balance alone cannot guarantee affordability.

The prototype offers ₹1,999, ₹2,499 and ₹2,999 budgets for 30 days, with ₹250, ₹500 or ₹1,000 top-ups. Renewal carries unused credit forward. A top-up leaves the expiry date unchanged.

### 3. Swiggy opportunity and unit economics

The hypothesis is that a predictable campus pickup window can turn occasional restaurant discovery into repeat meal occasions. Measure incremental orders against existing Swiggy usage, accounting for orders that would have happened anyway.

| Illustrative scenario | Calculation | Result |
| --- | --- | ---: |
| Collected meal sales | 100 single-meal pickups × ₹100 | ₹10,000 |
| Platform fee | 10% of collected sales | ₹1,000 |
| Kitchen payout | Sales less fee | ₹9,000 |
| Estimated kitchen profit | Payout less ₹7,000 operating cost and ₹300 waste loss | ₹1,700 |
| Platform contribution | Fees less 100 × ₹8 pickup cost | ₹200 |

These are **model inputs**, not Swiggy commercial terms or observed pilot results. At the assumed fee and pickup cost, platform contribution reaches zero at ₹80 per single-meal order before overhead. At ₹83.30 it is only ₹0.33. Support costs, refunds, incentives, taxes and payment costs could eliminate that margin. Test delivery cost per successful handoff first.

### 4. Proposed pilot and decision gates

| Phase | Execution | Evidence required to expand |
| --- | --- | --- |
| Baseline · 7 days | Recruit consenting students at two hostels, record skipped meals, outside spend and pickup preferences. Validate a kitchen and one permitted drop point. | Comparable baseline, headcount commitment, packaging and delivery quote, food safety checks |
| Trial · 14 days | Start with one dinner window and one kitchen. Measure orders prepared, handed over, cancelled and left over. | Proposed gates of ≥90% on-time pickups, ≤5% no-shows, zero duplicate debits, lower median student spend and positive contribution after direct costs |
| Repeat · 30 days | Track renewal and compare with a similar hostel. Introduce another kitchen only after the first route is viable. | Repeat rate, incremental transactions, complaint rate, kitchen margin and weighed waste per collected meal |

For a planning scenario of 50 successful pickups per day over 14 days, ₹8 per pickup implies ₹5,600 in direct fulfillment expense. Budget staffing, onboarding, packaging and contingency separately before launch. The trial also needs a kitchen cutoff and a cancellation policy that compensates prepared meals fairly.

## Prototype and engineering · 30%

### Architecture

```mermaid
flowchart TB
  Student["Student · phone sign-in / campus menu"]
  Staff["Delivery · QR scanner"]
  Partner["Restaurant · costs and availability"]
  Admin["Admin · sales and exceptions"]
  Student --> Web["Next.js App Router · React + TypeScript"]
  Staff --> Web
  Partner --> Web
  Admin --> Web
  Web -->|Local or approved domain| Food["/api/swiggy · OAuth PKCE"]
  Food --> MCP["Swiggy Food MCP · discovery only"]
  Web -->|Public walkthrough| Sample["Sample phone and campus dishes"]
  Sample --> Plan
  Web --> Plan["/api/swiggy/plan · reserve / cancel / collect"]
  Web --> Ops["/api/operations · scoped reports"]
  Plan --> Rules["Reservation ledger · integer paise"]
  Ops --> Rules
  Rules --> Local["Local · SQLite on disk"]
  Rules --> Preview["Vercel · isolated in-memory SQLite per request"]
  Preview <--> Browser["Demo snapshot in this browser · Web Locks"]
  Web -. optional email profile .-> Supabase["Supabase Auth + Postgres"]
  Web -. optional forecasting .-> AI["FastAPI · separate Python service"]
```

### Order lifecycle

```text
                         ┌── Cancelled ──► release hold
                         │
Available ── reserve ──► Held ──► Preparing ──► In transit ──► Ready
                         │                                      │
                         └── Expired ────► release hold         │ first valid scan
                                                                ▼
                                                Collected ──► record sale
                                                     │
                                                     └── repeat scan ──► no debit
```

| Engineering choice | Implementation |
| --- | --- |
| OAuth boundary | [Swiggy route](app/api/swiggy/route.ts) uses state and PKCE. Swiggy collects the OTP. The browser never receives an MCP bearer token in JavaScript. Swiggy permission is separate from an optional Supabase email profile. |
| Narrow tool access | [Food adapter](lib/swiggy/food.ts) allows `get_addresses`, `search_restaurants`, `get_restaurant_menu` and `search_menu`. No arbitrary tool execution or checkout call. |
| Booking consistency | [Ledger](lib/plan/store.ts) uses SQLite transactions, request identifiers and integer paise. Holds expire after 30 minutes. Kitchen closure blocks new reservations. Existing reservations keep their price. |
| Time and attribution | [Reports](lib/plan/report.ts) use IST, Monday-start weeks and calendar months. Deposits are separate from sales. Bookings count on creation, revenue on collection. Waste is entered by weight and cost. |
| Deployment boundary | [Preview transport](lib/plan/client.ts) serializes tabs with Web Locks. [Preview storage](lib/plan/preview.ts) restores bounded rows into a fresh in-memory database. No real student, staff or payment privileges derive from that snapshot. |

**Why two storage modes?** Local development uses a private SQLite file and staff login. The public demo has no shared server disk. Its browser snapshot is editable and can be cleared or replayed. The demo demonstrates the workflow within one browser and cannot enforce financial settlement or pickup across devices. A live pilot needs a shared transactional database, verified identities, server-side permissions, immutable ledger entries and reconciliation.

### Run locally

Use Node.js 24, npm and a Supabase project. Create the environment file below, then run these commands from the repository root.

```sh
npm ci
npm run dev -- --hostname localhost --port 3000
```

Create `.env.local` **before starting the server** with your own public Supabase settings and the exact local app URL.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Open [localhost](http://localhost:3000/login). Swiggy OAuth uses `http://localhost:3000/api/swiggy` locally and `https://swiggy-hackathon-2026.vercel.app/api/swiggy` for the official site. A fork needs its own authorized redirect URI. See the [Swiggy developer quickstart](https://mcp.swiggy.com/builders/docs/start/developer/). The hosted callback is registered but Swiggy has not yet allowlisted it. [Request production access](https://mcp.swiggy.com/builders/access/) for Food and the exact HTTPS callback above. Only after approval, set `NEXT_PUBLIC_SWIGGY_MCP_APPROVED=1` in Vercel Production and redeploy. This restores the Swiggy-hosted phone prompt. The placeholder phone demo grants no authenticated permissions.

<details>
<summary>Local staff setup, optional services and deployment</summary>

- Create an ignored `.messmate/admin.json` for local staff access. Store `name`, a cryptographically random `salt` string and `hash` as hex from Node’s `scryptSync(password, salt, 32)`. Never publish this file or the local SQLite database.
- For Supabase profiles, review [schema](lib/schema.sql) and [migrations](lib/migrations) before applying them to an existing project. The email fallback uses Supabase Auth.
- For forecasting, install [Python dependencies](server/requirements.txt) in a virtual environment. From `server/`, run `python -m uvicorn main:app --host 127.0.0.1 --port 8000`. Set `FASTAPI_URL` to a deployed HTTPS service on Vercel. The model uses synthetic inputs for demonstration. Check `/api/ai/health` separately.
- Vercel builds from the repository root. The official domain is pinned in [hosted settings](lib/swiggy/hosted.ts). The Vercel build enables isolated demo mode. Host aliases and preview URLs are excluded from the OAuth allowlist.
- The separate Supabase order and Razorpay integrations require server-side credentials and webhook verification. They are outside the demo checkout. Do not use live payment keys for this walkthrough.

</details>

### Verification

```sh
npm test -- --exclude tests/schema.test.ts
npx tsc --noEmit
npm run build
npx playwright install chromium
npm run test:e2e -- --reporter=list
```

The offline suite covers malformed input, expired prices, insufficient funds, wrong-kitchen scans, double redemption, cost attribution and hosted session recovery. [Hosted flow test](tests/hosted.test.ts) uses a mocked OAuth exchange. [Browser tests](tests/swiggy.e2e.ts) exercise desktop and mobile discovery and pickup. The separate schema suite requires a configured Supabase database.

---

Independent case-study prototype. All third-party names belong to their respective owners.
