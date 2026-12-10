import type { Metadata } from "next";
import "./globals.css";

// App-wide metadata reflects the MessMate product
export const metadata: Metadata = {
  title: "MessMate - Affordable Daily Mess Meals",
  description:
    "AI-powered hostel mess replacement with affordable batch delivery and hygiene transparency.",
};

// Root layout keeps the warm Swiggy-inspired surface across all pages
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-surface-muted text-ink">
        {children}
      </body>
    </html>
  );
}
