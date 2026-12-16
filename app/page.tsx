import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";

export const metadata: Metadata = {
  title: "MİZAN | Video ve Kamera Tabanlı Hareket Analizi",
  description:
    "Spor kulüpleri, akademiler, fizyoterapi klinikleri ve performans stüdyoları için ek sensör gerektirmeden eklem açısı ve teknik analizi.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "MİZAN | Video ve Kamera Tabanlı Hareket Analizi",
    description:
      "Ek sensör gerektirmeden 33 eklem noktası ölçümü, şınav/mekik/plank form motoru, branş teknikleri ve kurumsal PDF raporlama.",
    url: "/",
    type: "website",
    locale: "tr_TR",
  },
};

export default function HomePage() {
  return <HomeClient />;
}
