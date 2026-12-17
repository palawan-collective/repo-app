import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { ToastProvider } from "@/components/Toast";

export const metadata: Metadata = {
  title: {
    default: "RepoIntel — GitHub Repository Intelligence & Opportunity Library",
    template: "%s · RepoIntel",
  },
  description:
    "Paste a public GitHub URL to scan, understand, evaluate license and hidden costs, and save the open-source opportunities worth building on — a MerQato Digital research studio.",
  applicationName: "RepoIntel",
  metadataBase: new URL("https://repointel.merqato.digital"),
};

const THEME_INIT = `(function(){try{var t=localStorage.getItem('repointel-theme');if(t==='dark'){document.documentElement.classList.add('dark');}}catch(e){}})();`;

const FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,500;0,600;1,500;1,600&family=Open+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&family=Open+Sans+Condensed:wght@600;700&display=swap";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href={FONT_HREF} rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body className="flex min-h-screen flex-col bg-paper font-sans text-ink">
        <ToastProvider>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </ToastProvider>
      </body>
    </html>
  );
}
