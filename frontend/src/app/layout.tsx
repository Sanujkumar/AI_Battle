import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Battle Room — AI Creative Arena",
  description: "Real-time AI-powered creative battle platform",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-battle-bg">
        {children}
      </body>
    </html>
  );
}
