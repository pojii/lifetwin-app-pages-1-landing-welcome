import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LifeTwin Health Dashboard",
  description: "Wellness dashboard generated from LifeTwin input fields"
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
