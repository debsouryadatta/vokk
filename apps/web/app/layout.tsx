import type { Metadata } from "next";
import { APP_BRAND } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: APP_BRAND.name,
  description: APP_BRAND.shortDescription
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
