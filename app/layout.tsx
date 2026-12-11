import type { Metadata } from "next";
import { connection } from "next/server";
import { Inter, Manrope } from "next/font/google";
import "./globals.css";

// The nonce-based CSP requires Next's framework and RSC scripts to be rendered
// against the incoming request. This opts out of a stale static nonce-less shell.
export const instant = false;

const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--font-inter" });
const manrope = Manrope({ subsets: ["latin"], display: "swap", variable: "--font-manrope" });

export const metadata: Metadata = {
  title: {
    default: "FinTrack — A clearer way to money",
    template: "%s | FinTrack",
  },
  description:
    "A thoughtful workspace for understanding your spending, planning your budget, and making room for what matters.",
  applicationName: "FinTrack",
  openGraph: {
    title: "FinTrack — A clearer way to money",
    description:
      "A thoughtful workspace for understanding your spending and planning what matters next.",
    siteName: "FinTrack",
    type: "website",
  },
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  await connection();
  return (
    <html lang="en" className={`${inter.variable} ${manrope.variable} h-full antialiased`} data-scroll-behavior="smooth">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
