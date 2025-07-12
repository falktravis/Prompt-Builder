import type { Metadata } from "next";
import { ConfigProvider } from "antd";
import "./globals.css";

export const metadata: Metadata = {
  title: "Prompt Composer",
  description: "Compose prompts, rules faster. Drag and drop modular components to create better prompts or rules.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ConfigProvider>
          <main>{children}</main>
        </ConfigProvider>
      </body>
    </html>
  );
}
