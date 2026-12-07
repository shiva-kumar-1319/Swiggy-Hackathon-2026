# Swiggy MessMate — AI-Powered Hostel Mess Replacement System

**Swiggy Food for Thought 2.0 — National Business Case Competition**

## Overview

MessMate replaces expensive, unhygienic hostel mess food with a ₹2,000-3,000/month subscription delivering fresh meals from verified campus restaurants via AI-optimized batch delivery.

**Problem**: Students pay ₹8,200/month (mess ₹5,000 + outside food ₹3,200) for poor quality food
**Solution**: ₹2,500/month subscription with hygiene transparency, AI forecasting, 70% delivery cost reduction

## Tech Stack (100% Free)

- **Frontend**: Next.js 15 + TypeScript + Tailwind CSS v4
- **Backend**: Python FastAPI (separate `server/` folder)
- **Database**: Supabase (PostgreSQL + Realtime + Auth)
- **AI/ML**: TensorFlow LSTM + scikit-learn
- **Queue**: Redis + BullMQ (Docker local)
- **Maps**: Leaflet + OpenStreetMap
- **Payments**: Razorpay Test Mode
- **Deploy**: Vercel + Render + Supabase

## Project Structure

```
messmate/
├── app/                    # Next.js App Router pages
│   ├── page.tsx           # Landing page
│   ├── login/             # Phone OTP login
│   ├── onboarding/        # User profile setup
│   ├── subscribe/         # Subscription plans
│   ├── today/             # Today's AI menu + QR
│   ├── partner/           # Restaurant & delivery dashboards
│   ├── admin/             # Admin analytics
│   └── api/               # API routes
├── components/            # React components
├── lib/                   # Utilities & Supabase client
│   ├── supabase.ts       # Supabase client + types
│   ├── schema.sql        # Database schema
│   └── seed.sql          # Seed data
├── stores/               # Zustand stores
├── server/               # Python FastAPI backend
│   ├── main.py
│   ├── ai_engine.py      # LSTM + sklearn models
│   └── requirements.txt
├── tests/                # Vitest + Playwright tests
└── docker-compose.yml    # Local Redis
```

## Day 1: Database Setup

### 1. Create Supabase Project

1. Go to [supabase.com](https://supabase.com) → New Project
2. Save **Project URL** and **anon public key**
3. Go to SQL Editor → Run `lib/schema.sql`
4. Run `lib/seed.sql` for sample data

### 2. Configure Environment

```bash
cp .env.example .env.local
# Edit .env.local with your Supabase credentials
```

### 3. Run Tests

```bash
npm test
```

Tests verify:
- All 6 tables exist
- 3 restaurants seeded
- 10 meals seeded across 3 restaurants
- Hygiene scores 4.0-5.0
- RLS policies declared
- Indexes created

## Database Schema

| Table | Purpose |
|-------|---------|
| `users` | Student profiles (phone, hostel_block, dietary_pref) |
| `restaurants` | Campus partners (FSSAI license, hygiene_score) |
| `meals` | Menu items (price, nutrition, capacity, hygiene) |
| `subscriptions` | Student plans (pro/premium, QR code, status) |
| `meal_ratings` | Student feedback (1-5 stars) |
| `delivery_batches` | Batch delivery groups (hostel_block, time_slot) |

## RLS Policies

- Users: Read/update own data only
- Subscriptions: Users manage own subscriptions
- Meals: Public read (menu visibility)
- Meal Ratings: Public read, users write own
- Delivery Batches: Students read own hostel_block
- Restaurants: Public read

## Development

```bash
# Install deps
npm install

# Dev server
npm run dev

# Run tests
npm test

# Lint
npm run lint

# Type check
npx tsc --noEmit
```

## Competition Deliverables

### Business Case (70%)
- Campus Insight: IIIT Delhi hospitalization incident, 82% fell sick
- Solution: Subscription replacing mess entirely
- User Journey: Subscribe → AI Menu → QR Pickup → Rate
- Business Impact: ₹2.4Cr ARR at 10K students
- Execution: Swiggy's 7L students, 4800 campuses, Dineout network

### Prototype (30%)
- Problem-Solution Fit: Mess replacement, not food delivery
- Core Journey: Subscribe → Today's Menu → Batch Delivery → Hygiene QR
- Swiggy MCP: Student Rewards verify, Campus Streaks locations, Instamart logistics
- Feasibility: 100% free stack, batch delivery 70% cost reduction

## Video Demo Flow (3 min)

1. **0:00-0:20** — Mess food horror story (hospitalization)
2. **0:20-0:40** — Subscribe to MessMate Pro (₹2,499/mo)
3. **0:40-1:00** — AI shows tomorrow's personalized menu
4. **1:00-1:30** — Batch delivery: partner navigates, scans QR at hostel
5. **1:30-1:50** — Student rates meal, sees FSSAI hygiene score
6. **1:50-2:10** — Admin dashboard: revenue, waste saved, hygiene trends
7. **2:10-2:30** — Tagline: "Swiggy doesn't deliver food. Swiggy replaces the mess."

## License

MIT — Built for Swiggy Food for Thought 2.0