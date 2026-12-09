import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/user-menu";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "SpecMyMotor — Spec it like new. Find it used.",
    template: "%s · SpecMyMotor",
  },
  description:
    "Find a used car by exact factory spec — model, trim, colour, wheels, packs and options — and get an alert the moment one is listed.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <header className="border-b border-line bg-white">
          <div className="mx-auto flex max-w-[96rem] items-center justify-between gap-4 px-4 py-3">
            <Link href="/" className="flex items-baseline gap-2">
              <span className="text-xl font-extrabold tracking-tight text-brand">
                Spec<span className="text-foreground">My</span>Motor
              </span>
              <span className="hidden text-xs text-muted sm:inline">
                Spec it like new. Find it used.
              </span>
            </Link>
            <nav className="flex items-center gap-4 text-sm font-medium">
              <Link href="/search" className="hover:text-brand">
                Search
              </Link>
              <Link href="/vin" className="hidden hover:text-brand sm:inline">
                VIN check
              </Link>
              <Link href="/assistant" className="hidden hover:text-brand sm:inline">
                Assistant
              </Link>
              <Suspense fallback={<span className="text-muted">…</span>}>
                <UserMenu />
              </Suspense>
            </nav>
          </div>
        </header>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-line bg-white text-xs text-muted">
          <div className="mx-auto flex max-w-[96rem] flex-wrap items-center justify-between gap-2 px-4 py-4">
            <span>© SpecMyMotor · Northern Ireland</span>
            <span className="flex gap-4">
              <Link href="/how-it-works" className="hover:text-brand">
                How it works
              </Link>
              <Link href="/vin" className="hover:text-brand">
                VIN check
              </Link>
              <Link href="/dealers" className="hover:text-brand">
                For dealers
              </Link>
              <Link href="/privacy" className="hover:text-brand">
                Privacy
              </Link>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
