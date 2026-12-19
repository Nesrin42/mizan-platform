import type { Metadata } from "next";
import { HomeClient } from "@/components/HomeClient";

export const metadata: Metadata = {
  title: "MİZAN | Hareketinizi Ölçün. Performansınızı Geliştirin.",
  description:
    "Kamera tabanlı biyomekanik hareket analizi, 2B/3B iskelet takibi, Türkçe sesli geri bildirim ve PDF performans raporlama platformu.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "MİZAN | Hareketinizi Ölçün. Performansınızı Geliştirin.",
    description:
      "Ek sensör gerektirmeden 12 ana eklem noktası ölçümü, şınav/mekik/plank analizi, branş modülleri ve kurumsal PDF raporlama.",
    url: "/",
    type: "website",
    locale: "tr_TR",
  },
};

export default function HomePage() {
  return <HomeClient />;
}
