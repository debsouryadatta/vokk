import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VOKK",
  description: "Local-first AI short-form video editor"
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
