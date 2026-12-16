import type { Metadata } from "next";
import { BranslarClient } from "@/components/BranslarClient";

export const metadata: Metadata = {
  title: "Branşlar ve Biyomekanik Açı Kütüphanesi",
  description:
    "Şınav, mekik, plank, basketbol serbest atış, tenis servis ve dart atışı için ideal eklem açıları, kamera yerleşimi ve kurumsal kullanım rehberleri.",
  alternates: {
    canonical: "/branslar",
  },
  openGraph: {
    title: "Branşlar ve Biyomekanik Açı Kütüphanesi | MİZAN",
    description:
      "Kuvvet ve branş tekniklerinde hedeflenen eklem açısı aralıklarını inceleyin ve canlı analiz stüdyosunu tek tıkla başlatın.",
    url: "/branslar",
    type: "website",
    locale: "tr_TR",
  },
};

export default function BranslarPage() {
  return <BranslarClient />;
}
