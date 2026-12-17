import type { Metadata, Viewport } from "next";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import { AppShell } from "@/components/layout/app-shell";
import { Web3Provider } from "@/components/providers/web3-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "QMS Pulse — QMS Testnet Suite",
    template: "%s · QMS Pulse",
  },
  description:
    "Everyday on-chain payments, real-time block intelligence, and persistent activity tracking for the QMS Testnet ecosystem.",
};

export const viewport: Viewport = {
  themeColor: "#101729",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="font-sans">
        <Web3Provider>
          <AppShell>{children}</AppShell>
        </Web3Provider>
      </body>
    </html>
  );
}
