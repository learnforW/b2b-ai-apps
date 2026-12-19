import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Resume & Candidate Shortlist Screener · learnforw",
  description:
    "Screen PDF resumes against a weighted Job Description rubric with server-side verbatim evidence verification and deterministic TypeScript scoring.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased transition-colors dark:bg-[#0b1120] dark:text-slate-100">
        {children}
      </body>
    </html>
  );
}
