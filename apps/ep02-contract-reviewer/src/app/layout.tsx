import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Contract Red-Flag Reviewer — learnforw",
  description:
    "AI-powered B2B Contract & NDA Red-Flag Reviewer with server-side verbatim quote verification, deterministic risk scoring, redline email drafts, and RFC 4180 CSV export.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#090e1a] dark:text-slate-100 antialiased">
        {children}
      </body>
    </html>
  );
}
