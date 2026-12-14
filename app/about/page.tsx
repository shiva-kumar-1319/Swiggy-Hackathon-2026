import { awaitingApproval } from '@/lib/swiggy/availability'
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

// Student-friendly value propositions shown on the landing page
const highlights = [
  {
    title: "Plan your food budget",
    description:
      "See how many meals your monthly credit covers before you reserve.",
  },
  {
    title: "Shared pickup",
    description:
      "Choose a campus gate or hostel lobby for your meal handoff.",
  },
  {
    title: "One scan per meal",
    description:
      "Staff scan your QR once to deduct the reserved amount. Unused holds expire in 30 minutes.",
  },
];

// Simple brand mark used in the landing header
function BrandMark() {
  return (
    <span className="flex items-center gap-2 text-xl font-bold text-primary">
      <span className="flex h-9 w-9 items-center justify-center rounded-card bg-primary text-white">
        M
      </span>
      MessMate
    </span>
  );
}

export default function AboutPage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark />
          <nav className="flex items-center gap-2">
            <Link href="/login?mode=login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/login?mode=signup&method=email">
              <Button size="sm">Sign up</Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6 lg:px-8">
        <section className="grid items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-6">
            <span className="inline-flex rounded-full bg-primary-soft px-3 py-1 text-sm font-medium text-primary-hover">
              Built for hostel life
            </span>
            <h1 className="max-w-xl text-4xl font-bold leading-tight text-ink sm:text-5xl">
              One monthly budget. Pay at pickup.
            </h1>
            <p className="max-w-xl text-lg text-ink-muted">
              Compare meals near your hostel, reserve a plate and show your QR at pickup. Try the full flow with demo credit.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/subscribe">
                <Button size="lg" fullWidth>
                  Choose a plan
                </Button>
              </Link>
              <Link href="/login?method=phone">
                <Button size="lg" variant="secondary" fullWidth>
                  {awaitingApproval ? 'Try phone demo' : 'Continue with Swiggy'}
                </Button>
              </Link>
            </div>
          </div>

          <Card className="bg-gradient-to-br from-primary to-primary-hover text-white">
            <p className="text-sm font-medium uppercase tracking-wide text-white/80">
              Campus menu · Example
            </p>
            <h2 className="mt-3 text-3xl font-bold">Paneer butter masala</h2>
            <p className="mt-2 text-white/85">
              Freshly prepared, 650 kcal, ready before lunch.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/20 pt-6 text-center">
              <div>
                <p className="text-2xl font-bold">₹180</p>
                <p className="text-xs text-white/75">per meal</p>
              </div>
              <div>
                <p className="text-2xl font-bold">4.8</p>
                <p className="text-xs text-white/75">hygiene score</p>
              </div>
              <div>
                <p className="text-2xl font-bold">15 sec</p>
                <p className="text-xs text-white/75">demo QR wait</p>
              </div>
            </div>
          </Card>
        </section>

        <section className="mt-20 grid gap-6 md:grid-cols-3">
          {highlights.map((highlight) => (
            <Card key={highlight.title} className="space-y-2">
              <h3 className="text-lg font-semibold text-ink">
                {highlight.title}
              </h3>
              <p className="text-sm text-ink-muted">{highlight.description}</p>
            </Card>
          ))}
        </section>
      </main>

      <footer className="border-t border-gray-100 bg-white py-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-center justify-between gap-2 px-4 text-sm text-ink-muted sm:flex-row sm:px-6 lg:px-8">
          <span>MessMate for campuses</span>
          <nav className="flex flex-wrap gap-4 font-semibold"><Link href="/admin">Admin</Link><Link href="/partner/sales">Restaurant sales</Link><Link href="/partner/delivery">Scan pickup</Link></nav>
        </div>
      </footer>
    </div>
  );
}
