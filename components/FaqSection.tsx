"use client";

import { useState } from "react";
import { ChevronDown, HelpCircle } from "lucide-react";

interface FaqItem {
  q: string;
  a: string;
}

const FAQ_ITEMS: FaqItem[] = [
  {
    q: "MİZAN için özel bir kamera veya vücut sensörü gerekiyor mu?",
    a: "Hayır. Güncel bir tarayıcıya sahip dizüstü bilgisayar, masaüstü web kamerası veya tablet kamerası yeterlidir. Vücuda takılan herhangi bir sensör veya ek optik donanım gerekmez.",
  },
  {
    q: "Kamera görüntüleri sunucuya yükleniyor mu? KVKK açısından durum nedir?",
    a: "Canlı analiz sırasında poz tespiti MediaPipe ile doğrudan kullanıcının tarayıcısında (cihaz içi / edge) çalışır. Kamera akışı sunucuya gönderilmez; oturum özetleri yerel olarak saklanır ve PDF raporları cihaz içinde oluşturulur.",
  },
  {
    q: "Şu anda hangi egzersiz ve branş modülleri aktif olarak destekleniyor?",
    a: "Kuvvet & merkez bölge kategorisinde Şınav, Mekik ve Statik Duruş (Plank); branş teknikleri kategorisinde ise Basketbol Serbest Atış, Tenis Servis ve Dart Atışı modülleri aktiftir.",
  },
  {
    q: "Yarım tekrarlar ile tam tekrarlar nasıl ayrıştırılıyor?",
    a: "Şınav ve mekik modülleri eklem açılarının başlangıç, iniş/kapanış ve tam dönüş fazlarını izler. Hedef açı eşiğine ulaşmadan geri dönülen hareketler eksik tekrar olarak ayrılır ve yalnızca tam tekrarlar geçerli sayılır.",
  },
  {
    q: "PDF raporlarında hangi veriler yer alır?",
    a: "Raporda antrenman tarih-saati, egzersiz türü, tamamlanan tekrar, doğru/hatalı tekrar sayıları, plank/doğru formda kalma süresi, ölçülen eklem açılarının minimum/ortalama/maksimum değerleri, tespit edilen hatalar ve genel özet bulunur. Ölçülmeyen alanlar uydurulmaz.",
  },
];

export function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section id="sss" className="scroll-mt-24 space-y-5">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700 dark:border-zinc-800 dark:bg-[#18181B] dark:text-zinc-300">
          <HelpCircle className="h-3.5 w-3.5 text-orange-500 dark:text-cyan-400" />
          Sıkça Sorulan Sorular
        </span>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
          Kurumsal kurulum ve teknik altyapı hakkında
        </h2>
      </div>

      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-xs dark:divide-zinc-800 dark:border-zinc-800 dark:bg-[#18181B]">
        {FAQ_ITEMS.map((item, idx) => {
          const isOpen = openIndex === idx;
          return (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenIndex(isOpen ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-900/50"
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                  {item.q}
                </span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-500 transition-transform dark:text-zinc-400 ${
                    isOpen ? "rotate-180 text-orange-500 dark:text-cyan-400" : ""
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
