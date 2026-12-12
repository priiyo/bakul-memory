import type { Metadata, Viewport } from "next";
import "@fontsource/noto-serif-bengali/400.css";
import "@fontsource/noto-serif-bengali/500.css";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/500.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource/cormorant-garamond/500.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "বকুলতলার স্মৃতি",
  description: "চন্দ্রিমা উদ্যানের এক বকুল গাছের নিচের একটি স্মৃতি।",
  icons: { icon: `${process.env.NEXT_PUBLIC_BASE ?? ""}/images/bakul-flower.png` },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
  themeColor: "#07060a",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="bn">
      <body className="antialiased">{children}</body>
    </html>
  );
}
