import type { Metadata } from "next";
import { Sora, Geist, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sora = Sora({ variable: "--font-sora", subsets: ["latin"] });
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "GymFlow — Il mio programma",
  description: "Schede, progressioni e storico allenamenti personali online.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "GymFlow", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/gymflow-icon.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },

};

export const viewport = { themeColor: "#F6F7FA", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="it" data-theme="light" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "(function(){var t=\"light\";try{if(localStorage.getItem(\"gymflow-theme\")===\"dark\")t=\"dark\";}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name=\"theme-color\"]');if(m)m.setAttribute(\"content\",t===\"dark\"?\"#0A0B0E\":\"#F6F7FA\");})();" }} /></head>
      <body className={`${sora.variable} ${geist.variable} ${mono.variable}`}>{children}</body>
    </html>
  );
}

