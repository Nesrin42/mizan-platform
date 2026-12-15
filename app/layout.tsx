import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ThemeProvider } from "@/components/ThemeProvider";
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
  title: "MİZAN | Kurumsal Yapay Zeka Biyomekanik ve Performans Platformu",
  description:
    "Spor kulüpleri, akademiler ve fizyoterapi klinikleri için sensörsüz 2B/3B hareket analizi, eklem açısı ölçümü, Türkçe sesli koçluk ve kurumsal PDF raporlama.",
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
                <header className="no-print sticky top-0 z-40 h-16 border-b border-slate-200/80 bg-white/80 dark:border-zinc-800/90 dark:bg-[#09090B]/85" />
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
