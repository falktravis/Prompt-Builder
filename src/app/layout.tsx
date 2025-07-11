import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prompt Builder | Open-Source Prompting IDE for Devs",
  description: "Build faster with a free modular prompting tool for developers. Drag and drop to build better prompts for better outputs.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <main>{children}</main>
      </body>
    </html>
  );
}
