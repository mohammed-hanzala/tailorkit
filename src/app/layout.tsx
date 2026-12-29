import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Link from "next/link";
import { after } from "next/server";
import type { ReactNode } from "react";
import { getSession } from "../server/currentUser.ts";
import { cleanUpGuests } from "../server/guestCleanup.ts";
import { logOutAction } from "./account/actions.ts";
import { BrandMark } from "./BrandMark.tsx";
import { GuestBanner } from "./GuestBanner.tsx";
import { SiteNav } from "./SiteNav.tsx";
import "./globals.css";
import "./styles/account.css";
import "./styles/applications.css";
import "./styles/profile.css";

/** Downloaded when the app is built and served by the app itself, so visitors never contact Google. */
const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "TailorKit", template: "%s – TailorKit" },
  description: "Tailor your resume to a job without inventing facts.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  const hasAccount = session && !session.guestUntil;
  after(cleanUpGuests);
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <a href="#content" className="skip-link">Skip to content</a>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="brand">
              <BrandMark />
              TailorKit
            </Link>
            {session && <SiteNav />}
            {hasAccount ? (
              <form action={logOutAction} className="header-actions">
                <button className="button ghost small">Log out</button>
              </form>
            ) : (
              <div className="header-actions">
                <Link href="/login" className="button ghost small">Log in</Link>
                <Link href="/signup" className="button small">Sign up</Link>
              </div>
            )}
          </div>
        </header>
        {session?.guestUntil && <GuestBanner until={session.guestUntil} />}
        <main id="content" tabIndex={-1}>{children}</main>
      </body>
    </html>
  );
}
