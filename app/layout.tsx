import { Suspense } from "react";
import type { Metadata } from "next";
import { AppReady } from "@/components/AppReady";
import { BottomNav } from "@/components/Layout/BottomNav";
import { Header } from "@/components/Layout/Header";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { SWRProvider } from "@/components/SWRProvider";
import { ToastProvider } from "@/components/ToastProvider";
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
      <body className="flex min-h-full flex-col bg-background pb-[68px] text-text md:pb-0">
        <AppReady />
        <SWRProvider>
          <Suspense fallback={<div className="h-14 bg-swiggy" />}>
            <Header />
          </Suspense>
          <ErrorBoundary>{children}</ErrorBoundary>
          <Suspense fallback={null}>
            <BottomNav />
          </Suspense>
        </SWRProvider>
        <ToastProvider />
      </body>
    </html>
  );
}
