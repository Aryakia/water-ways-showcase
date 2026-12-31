import { localPath } from "@/lib/paths";
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Water Ways · Water Systems Thinkers Atlas",
  description:
    "An interactive GIS atlas linking water system dynamics researchers to the river basins and aquifers they study.",
  openGraph: {
    title: "Water Ways",
    description: "Systems thinkers mapped to the river basins and aquifers they study.",
    type: "website",
  },
  icons: {
    icon: localPath("/favicon.svg"),
    shortcut: localPath("/favicon.svg"),
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
