import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ThemeProvider } from "@/components/ThemeProvider";
import { getSiteUrl } from "@/lib/siteConfig";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "MİZAN | Video ve Kamera Tabanlı Hareket Analizi",
    template: "%s | MİZAN",
  },
  description:
    "Spor kulüpleri, akademiler ve fizyoterapi klinikleri için ek sensör gerektirmeden eklem açısı ve teknik analizi, 2B/3B iskelet ölçümü ve Türkçe PDF raporlama.",
  keywords: [
    "MİZAN",
    "biyomekanik analiz",
    "hareket analizi",
    "spor kulübü analiz yazılımı",
    "fizyoterapi eklem açısı ölçümü",
    "3B iskelet takibi",
    "sensörsüz spor analitiği",
  ],
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "MİZAN",
    title: "MİZAN | Video ve Kamera Tabanlı Hareket Analizi",
    description:
      "Ek sensör gerektirmeden eklem açısı ve teknik analizi. Standart kamera veya video dosyasından 12 ana eklem noktası ölçümü, 2B/3B iskelet görünümü ve PDF raporlama.",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "MİZAN | Video ve Kamera Tabanlı Hareket Analizi",
    description:
      "Kulüpler, klinikler ve performans merkezleri için ek sensör gerektirmeden eklem açısı ve teknik analizi.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F8FAFC] text-slate-900 dark:bg-[#09090B] dark:text-zinc-100 font-sans">
        <ThemeProvider>
          <div className="flex min-h-screen flex-col">
            <Suspense
              fallback={
                <header className="no-print sticky top-0 z-40 h-16 border-b border-slate-200 bg-white dark:border-zinc-800 dark:bg-[#09090B]" />
              }
            >
              <Navbar />
            </Suspense>
            <main className="flex-1">{children}</main>
            <Footer />
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}
