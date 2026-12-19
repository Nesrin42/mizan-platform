"use client";

import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";

interface FaqItem {
  q: string;
  a: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    q: "Kamera görüntüleri nerede işleniyor?",
    a: "Canlı kamera akışı ve yüklenen yerel video dosyaları (MP4, WebM, MOV) yalnızca kullanıcının kendi tarayıcı belleğinde işlenir; harici sunuculara görüntü veya video kaydı gönderilmez. Kaydedilen sayısal oturum özetleri ise bireysel/demo kullanımda tarayıcının yerel depolamasında, kurumsal oturum açıldığında organizasyon veritabanında tutulur.",
  },
  {
    q: "Hangi cihazlar destekleniyor?",
    a: "Kamera veya video oynatma ile WebGL/Canvas destekleyen güncel tarayıcılara (Chrome, Edge, Safari, Firefox) sahip masaüstü bilgisayar, dizüstü bilgisayar, tablet ve mobil cihazlarda çalışır. Kare işleme hızı ve video kodek uyumluluğu (H.264 MP4, VP8/VP9 WebM vb.) cihaz donanımına ve tarayıcı desteğine bağlıdır.",
  },
  {
    q: "12 ana eklem noktası nasıl takip ediliyor?",
    a: "Tarayıcı içinde çalışan @mediapipe/tasks-vision PoseLandmarker modeli VIDEO modunda vücut pozunu algılar ve biyomekanik açıdan anlamlı 12 ana eklem noktasının (omuz, dirsek, bilek, kalça, diz ve ayak bileği) koordinatlarını çıkarır. GPU delegesi desteklenmeyen ortamlarda sistem otomatik olarak CPU delegesine geçer.",
  },
  {
    q: "3B model nasıl oluşturuluyor?",
    a: "MediaPipe'tan gelen worldLandmarks (desteklenmediğinde normalize landmarks) koordinatları, kalça orta noktası merkez alınarak Three.js sahnesindeki 12 ana eklem küresi ve kemik bağlantı silindirlerine doğrudan aktarılır. WebGL başlatılamayan cihazlarda 2B tuval iskelet çizimi çalışmaya devam eder.",
  },
  {
    q: "Hareket açıları nasıl hesaplanıyor?",
    a: "Her karede seçilen aktif tarafın (sağ veya sol; görünürlük puanı yüksek olan taraf) üç komşu eklem noktası (A–B–C) arasındaki vektörler üzerinden 2B görüntü düzleminde kosinüs bağıntısıyla tepe noktasındaki açı derece cinsinden hesaplanır. Kuvvet modüllerinde ani sıçramaları azaltmak için zaman tabanlı yumuşatma filtresi uygulanır.",
  },
  {
    q: "Sesli geri bildirim nasıl çalışıyor?",
    a: "Tarayıcının yerleşik Web Speech API (window.speechSynthesis) arayüzü kullanılarak tr-TR dilinde tekrar onayları ve form uyarıları seslendirilir. Üst üste konuşmayı önlemek için mesajlar arası bekleme süresi uygulanır ve stüdyodaki anahtardan istenildiğinde kapatılabilir; ses kalitesi ve erişilebilirlik tarayıcı/işletim sistemi ses desteğine bağlıdır.",
  },
  {
    q: "PDF raporunda hangi veriler bulunuyor?",
    a: "Tarayıcı içinde pdfmake ile oluşturulan PDF belgesinde yalnızca ilgili oturumda gerçekten ölçülen alanlar yer alır: tarih/saat, egzersiz türü, tamamlanan ve doğru/eksik tekrar sayıları, doğru formda kalma süresi, ölçülen eklem açılarının ortalama/minimum/maksimum değerleri, tespit edilen hatalar ve genel özet. Ölçülmeyen alanlar 'Ölçülmedi' olarak belirtilir.",
  },
  {
    q: "Sistem hangi hareketleri destekliyor?",
    a: "MİZAN şu anda 6 analiz modülünü destekler: kuvvet ve denge kategorisinde Şınav, Mekik ve Statik Duruş (Plank); branş kategorisinde Basketbol Serbest Atış, Tenis Servisi ve Dart Atışı.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="sss" className="scroll-mt-24 space-y-5">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-300">
          <HelpCircle className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
          Sıkça Sorulan Sorular
        </span>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
          Teknik altyapı ve ölçüm yöntemleri hakkında
        </h2>
      </div>

      <div className="divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#18181B]">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-slate-50 dark:hover:bg-zinc-900/50"
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {item.q}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform dark:text-zinc-400 ${
                    isOpen ? "rotate-180 text-blue-700 dark:text-blue-400" : ""
                  }`}
                />
              </button>
              {isOpen && (
                <div className="px-6 pb-5 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                  {item.a}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
