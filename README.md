# MessMate · Hostel meals on a monthly budget

![Next.js](https://img.shields.io/badge/Next.js-111111?style=flat-square&logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0F172A?style=flat-square&logo=tailwindcss)
![Swiggy Food MCP](https://img.shields.io/badge/Swiggy_Food_MCP-FC8019?style=flat-square&logo=swiggy&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-16382C?style=flat-square&logo=supabase)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat-square&logo=sqlite)
![FastAPI](https://img.shields.io/badge/FastAPI-00796B?style=flat-square&logo=fastapi&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-111111?style=flat-square&logo=vercel)

[**Open the live demo**](https://swiggy-hackathon-2026.vercel.app) · [Email login](https://swiggy-hackathon-2026.vercel.app/login?method=email) · [Phone demo](https://swiggy-hackathon-2026.vercel.app/login?method=phone) · [Try a meal](https://swiggy-hackathon-2026.vercel.app/subscribe) · [Operations](https://swiggy-hackathon-2026.vercel.app/admin)

**Swiggy Food for Thought 2.0 · Independent student prototype**

## The problem · Students can end up paying twice for dinner

A student pays a compulsory mess fee, misses dinner after a late lab and buys another meal. The same extra expense arises when the menu repeats or the student loses confidence in the food. A delivery discount only reduces the second bill.

In July 2022, students at **IIIT Basara, Telangana**, fell ill after a hostel lunch, according to a [media alert archived by India's Integrated Disease Surveillance Programme](https://idsp.mohfw.gov.in/WriteReadData/l892s/14707674351659432561.pdf). The incident illustrates why access to an alternative matters. Food safety still requires independent kitchen checks. The incident was separate from our Hyderabad research.

Our Balapur and MVSR Engineering College fieldwork covered **12 hostels and four restaurant quotes**. The hostel records list 370 students in total. Eight hostels marked mess fees as compulsory, and reported monthly fees across the 12 ranged from **₹4,500 to ₹8,000**. Recurring concerns included repetitive curries, hygiene and late preparation.

## How MessMate works

1. **Students choose a meal.** Compare nearby options, check how many meals fit the monthly credit and select a shared pickup point. A reservation holds the price. A cancellation or timeout releases it.
2. **Staff confirm pickup.** One valid QR scan deducts the held amount. Scanning again shows that the meal was collected and leaves the balance unchanged.
3. **Kitchens track the result.** Managers can close ordering, review weekly and monthly sales, and record costs and waste. Swiggy could group demand into predictable pickup windows and earn a fee on collected meals.

The first pilot should target meals students already buy outside. At hostels with compulsory fees, replacing mess spending would require an opt-out or credit agreement. Until then, compare each student's **total food spend** before and during the pilot.

## What could 12 hostels generate in a year?

**Base case · ₹22.2 lakh in meal sales, ₹2.22 lakh in platform fee revenue and ₹44,400 left after direct pickup costs.** These are estimates for one academic year. No paid pilot has established adoption or net profit.

Assume each active student collects 20 meals per month for 10 months at ₹100 each. The model uses a hypothetical 10% platform fee and ₹8 direct pickup cost per meal. Only collected meals count toward sales. Adding money to a plan produces no fee in this model.

| Uptake among 370 students | Active students | Meals per year | Meal sales | Platform fees | After pickup costs |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10% | 37 | 7,400 | ₹7,40,000 | ₹74,000 | ₹14,800 |
| **30%** | **111** | **22,200** | **₹22,20,000** | **₹2,22,000** | **₹44,400** |
| 50% | 185 | 37,000 | ₹37,00,000 | ₹3,70,000 | ₹74,000 |

At 30% uptake, 111 × 20 × 10 gives 22,200 pickups. Each ₹100 sale sends ₹90 to the kitchen and ₹10 to the platform. After ₹8 for pickup, ₹2 remains before overhead, support, refunds, taxes and payment costs. At **₹10 per pickup** that margin disappears. The pilot needs to measure the cost per successful handoff, including missed collections.

The 370 figure is the sum of the student counts in the hostel records. It gives a planning population. Individual survey participation and willingness to pay must be measured separately. The fee and cost assumptions are illustrative and carry no endorsement from Swiggy.

## Campus pilot

Start with outside meals students already buy. The ₹499 trial covers five ₹99 pickups and leaves ₹4. Compulsory hostel fees continue. A ₹69 sample meal earns ₹6.90 at a hypothetical 10% fee, below the ₹8 handoff assumption. Treat low prices as experiments requiring denser routes, lower costs or sponsor support.

- **Student** — Compare the sample combos, filter by daily credit, calories or protein, or reserve up to four portions of one dish with one wallet. The daily guide divides available paise by the selected number of shopping days (defaulting to remaining 24-hour periods), rounding down. For example, choose five days for ₹99.80 per day on the trial. The nearest-neighbour suggestions use similar collected dishes within your filters and available credit. Nutrition values are examples.
- **Kitchen** — Campus bookings use rolling 15-minute demo batches, 40 portions per kitchen across both pickup points. Server time decides the cutoff. Cancelling before the five-second preparation stage restores capacity. Later cancellations and expired meals release credit but remain counted as prepared. Staff see portions at risk separately from confirmed waste. The 15-second readiness timer compresses the journey for demonstrations.
- **Research** — Open Sales & operations → Pilot tools. Adjust the route and kitchen assumptions independently of the sales ledger. With consent, record anonymous comparable purchases and willingness to pay. Export CSV before reloading. Answers stay in memory. Report sample size separately from hostel occupancy.

[Five-slide outline and walkthrough](PILOT.md) · [Campus integration tests](tests/campus.test.ts)

## Try the prototype

> **Demo boundary** · The localhost developer flow uses Swiggy for phone verification and read-only Food discovery. The public domain awaits Swiggy approval and uses a sample phone, an on-screen code and campus meals. No SMS is sent. The monthly credit, order tracking, pickup settlement and reporting are simulations. No payment is collected and no Swiggy order is placed. The public demo uses one browser profile for every role.

### Sign-in options

The [main link](https://swiggy-hackathon-2026.vercel.app/) opens **Phone demo** and **Email** side by side. Email is selected by default on the public site. Use email and password for a saved Supabase profile. Choose Phone demo to try pickup without an account. The [product overview](https://swiggy-hackathon-2026.vercel.app/about) is also available from the MessMate logo.

On localhost or an approved deployment, select Phone to open Swiggy’s verification page for menu access. If the initial connection fails or times out, MessMate opens the email form. Email sign-in cannot authorize Swiggy menu access.

### Review the experience in two minutes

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

The two MVSR campus hostel entries account for 119 of the 370 students. Start with those two hostels to test whether one pickup point can serve enough diners. The four kitchens quoted ₹3,250–₹6,000 for 50 meals, or ₹65–₹120 per meal. At the modelled ₹90 kitchen payout, some menus would already exceed the budget. Compare portions and confirm what each quote covers before choosing the menu.

| Constraint | Product decision | What a pilot must establish |
| --- | --- | --- |
| Students need predictable spend when schedules change | Show remaining credit and meals at the selected price. Release cancelled or expired holds. | Compare total weekly spend, including mess fees, against each student’s baseline. |
| Kitchens quote different rates for recurring volumes and packaging | Allow kitchen-specific discounts, consolidated pickup and daily cost entry. | Obtain a written all-in quote per volume tier and a minimum committed headcount. |

Raw responses, contact details and commercial quotes stay private. Hostel occupancy, survey participation and paying customers are different denominators. Campus examples are illustrative and do not imply a signed partnership.

### 2. Student value and limits

A ₹2,499 plan funds **24 meals at ₹100**, **29 at ₹85**, or **7 at ₹349**. To cover 30 meals without a top-up, the average all-in price must be at most **₹83.30**. This makes a volume agreement and pickup density central to the proposal. A prepaid balance alone cannot guarantee affordability.

The prototype offers a ₹499 trial plus ₹1,999, ₹2,499 and ₹2,999 budgets for 30 days, with ₹250, ₹500 or ₹1,000 top-ups. Renewal carries unused credit forward. A top-up leaves the expiry date unchanged.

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
  Student["Student · email or phone demo / campus menu"]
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
