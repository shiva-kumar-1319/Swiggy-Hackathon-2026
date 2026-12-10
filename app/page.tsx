import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";

// Student-friendly value propositions shown on the landing page
const highlights = [
  {
    title: "AI meal planning",
    description:
      "Daily menus matched to your diet, budget and hostel block.",
  },
  {
    title: "Batch delivery",
    description:
      "Neighbours share one van, so every meal costs less to deliver.",
  },
  {
    title: "Hygiene transparency",
    description:
      "See verified kitchen scores before you pick today's meal.",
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

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandMark />
          <nav className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Log in
              </Button>
            </Link>
            <Link href="/subscribe">
              <Button size="sm">Get started</Button>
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
              Good food, lower bills, delivered together.
            </h1>
            <p className="max-w-xl text-lg text-ink-muted">
              MessMate replaces unpredictable mess meals with affordable daily
              menus from trusted kitchens. Order once, split the delivery, and
              eat well every day.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link href="/subscribe">
                <Button size="lg" fullWidth>
                  Choose a plan
                </Button>
              </Link>
              <Link href="/today">
                <Button size="lg" variant="secondary" fullWidth>
                  See today&apos;s menu
                </Button>
              </Link>
            </div>
          </div>

          <Card className="bg-gradient-to-br from-primary to-primary-hover text-white">
            <p className="text-sm font-medium uppercase tracking-wide text-white/80">
              Today&apos;s highlight
            </p>
            <h2 className="mt-3 text-3xl font-bold">Paneer butter masala</h2>
            <p className="mt-2 text-white/85">
              Freshly prepared, 650 kcal, delivered to Block A before lunch.
            </p>
            <div className="mt-8 grid grid-cols-3 gap-4 border-t border-white/20 pt-6 text-center">
              <div>
                <p className="text-2xl font-bold">₹120</p>
                <p className="text-xs text-white/75">per meal</p>
              </div>
              <div>
                <p className="text-2xl font-bold">4.8</p>
                <p className="text-xs text-white/75">hygiene score</p>
              </div>
              <div>
                <p className="text-2xl font-bold">15 min</p>
                <p className="text-xs text-white/75">delivery window</p>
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
          <span>Affordable meals, delivered together.</span>
        </div>
      </footer>
    </div>
  );
}
