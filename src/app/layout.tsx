import type { Metadata } from "next";

import { Inter } from 'next/font/google'
// Loaded here rather than in page.tsx so loading.tsx and error.tsx — which
// render before the page's own CSS exists — are styled too
import "./globals.scss";
 
// If loading a variable font, you don't need to specify the font weight
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: "Prompt Builder | Open-Source Prompting IDE for Devs",
  description: "Build faster with a free modular prompting tool for developers. Drag and drop to build better prompts for better outputs.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={inter.className}>
      <body>
        {/* A plain wrapper, not <main>: page.tsx renders the real <main>, and two
            of them meant two "main" landmarks for screen readers. */}
        <div className="app-root">{children}</div>
      </body>
    </html>
  );
}
