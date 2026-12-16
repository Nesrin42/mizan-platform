import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";

export const metadata: Metadata = {
  title: "MİZAN | Kurumsal Yapay Zeka Biyomekanik ve Performans Platformu",
  description:
    "Spor kulüpleri, akademiler, fizyoterapi klinikleri ve performans stüdyoları için standart kameradan çalışan 2B/3B hareket analizi ve Türkçe PDF raporlama platformu.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "MİZAN | Kurumsal Yapay Zeka Biyomekanik ve Performans Platformu",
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
