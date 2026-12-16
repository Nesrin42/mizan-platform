"use client";

import type { ExerciseId } from "@/lib/types";

interface ExerciseIllustrationProps {
  exerciseId: ExerciseId;
  className?: string;
}

/**
 * Altı egzersiz ve branş modülü için eklem noktalarını, kemik eksenlerini ve
 * ilgili hareket fazı açı yaylarını anatomik olarak gösteren teknik SVG çizimleri.
 */
export function ExerciseIllustration({
  exerciseId,
  className = "w-full h-36",
}: ExerciseIllustrationProps) {
  return (
    <svg
      viewBox="0 0 240 128"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Zemin / Referans Çizgisi */}
      <line
        x1="14"
        y1="108"
        x2="226"
        y2="108"
        className="stroke-slate-300 dark:stroke-zinc-700"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />

      {exerciseId === "pushup" && (
        <g>
          {/* Şınav: Avuç içi ve ayak ucu teması, dirsek bükülmüş alt iniş fazı */}
          {/* Üst konum hayalet kılavuzu (kesikli) */}
          <path
            d="M36 105 L108 62 L172 40 L166 105"
            className="stroke-slate-300 dark:stroke-zinc-700"
            strokeWidth="2"
            strokeDasharray="3 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Gövde hattı: Ayak bileği -> Kalça -> Omuz */}
          <path
            d="M36 105 L108 82 L172 64"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Baş ve boyun */}
          <line
            x1="172"
            y1="64"
            x2="188"
            y2="56"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx="196"
            cy="52"
            r="7.5"
            className="fill-white stroke-blue-700 dark:fill-zinc-900 dark:stroke-blue-400"
            strokeWidth="2.5"
          />
          {/* Kol (bükülmüş dirsek ≤95°) */}
          <path
            d="M172 64 L152 84 L168 106 L176 106"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Ayak ucu desteği */}
          <line
            x1="36"
            y1="105"
            x2="28"
            y2="108"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Dirsek açı yayı */}
          <path
            d="M161 75 A13 13 0 0 0 161 95"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="1.75"
          />
          {/* Eklem noktaları */}
          <circle cx="36" cy="105" r="3.2" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="108" cy="82" r="4" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="172" cy="64" r="4" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="152" cy="84" r="4" className="fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-900" strokeWidth="1.2" />
          <circle cx="168" cy="106" r="3.2" className="fill-slate-700 dark:fill-zinc-300" />
          <text
            x="104"
            y="36"
            className="fill-slate-700 dark:fill-zinc-300 text-[9.5px] font-mono font-semibold"
          >
            Dip ≤95° / Başlangıç ≥148°
          </text>
        </g>
      )}

      {exerciseId === "situp" && (
        <g>
          {/* Mekik: Sırtüstü yatıştan gövde-kalça bükümü, dizler bükülü ayaklar yerde */}
          {/* Yere yatay başlangıç referansı (kesikli) */}
          <line
            x1="44"
            y1="102"
            x2="112"
            y2="102"
            className="stroke-slate-300 dark:stroke-zinc-700"
            strokeWidth="2"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
          {/* Kalça -> Diz -> Ayak bileği (bükülü bacak) */}
          <path
            d="M112 102 L154 64 L186 105 L196 105"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Kalça -> Omuz (yukarı kalkış gövde hattı) */}
          <path
            d="M112 102 L72 54"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {/* Kollar göğüs/kulak hizasında öne */}
          <path
            d="M72 54 L94 46 L108 56"
            className="stroke-slate-700 dark:stroke-zinc-300"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Baş */}
          <circle
            cx="60"
            cy="40"
            r="7.5"
            className="fill-white stroke-blue-700 dark:fill-zinc-900 dark:stroke-blue-400"
            strokeWidth="2.5"
          />
          {/* Kalça-gövde açı yayı */}
          <path
            d="M98 85 A21 21 0 0 1 128 87"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="1.75"
          />
          {/* Eklem noktaları */}
          <circle cx="72" cy="54" r="4" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="112" cy="102" r="4.2" className="fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-900" strokeWidth="1.2" />
          <circle cx="154" cy="64" r="3.8" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="186" cy="105" r="3.2" className="fill-slate-700 dark:fill-zinc-300" />
          <text
            x="96"
            y="28"
            className="fill-slate-700 dark:fill-zinc-300 text-[9.5px] font-mono font-semibold"
          >
            Kalkış ≤72° • Diz 60°–130°
          </text>
        </g>
      )}

      {exerciseId === "plank" && (
        <g>
          {/* Plank: Ön kollar yerde (dirsek ~90°), gövde düz izometrik köprü */}
          {/* Doğrusal omurga kılavuz çizgisi */}
          <line
            x1="34"
            y1="72"
            x2="188"
            y2="46"
            className="stroke-blue-300 dark:stroke-blue-800"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          {/* Ayak bileği -> Diz -> Kalça -> Omuz */}
          <path
            d="M36 105 L40 78 L108 66 L174 54"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Baş nötr hizada */}
          <line
            x1="174"
            y1="54"
            x2="192"
            y2="49"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle
            cx="200"
            cy="47"
            r="7.5"
            className="fill-white stroke-blue-700 dark:fill-zinc-900 dark:stroke-blue-400"
            strokeWidth="2.5"
          />
          {/* Ön kol destek: Omuz -> Dirsek (90°) -> Bilek yerde */}
          <path
            d="M174 54 L172 104 L198 104"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Dirsek 90° diklik sembolü */}
          <path
            d="M172 93 L182 93 L182 104"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="1.5"
          />
          {/* Ayak bileği -> Parman ucu */}
          <line
            x1="36"
            y1="105"
            x2="26"
            y2="108"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Eklem noktaları */}
          <circle cx="36" cy="105" r="3.2" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="108" cy="66" r="4.2" className="fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-900" strokeWidth="1.2" />
          <circle cx="174" cy="54" r="4" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="172" cy="104" r="3.5" className="fill-slate-700 dark:fill-zinc-300" />
          <text
            x="66"
            y="34"
            className="fill-slate-700 dark:fill-zinc-300 text-[9.5px] font-mono font-semibold"
          >
            Omurga Hizası 152°–180°
          </text>
        </g>
      )}

      {exerciseId === "basketball_ft" && (
        <g>
          {/* Basketbol Serbest Atış: Diz bükümü -> yukarı kol uzanımı (bırakış) + top */}
          {/* Hazırlık kol pozisyonu (kesikli hayalet: 70°-105°) */}
          <path
            d="M106 42 L124 46 L128 30"
            className="stroke-slate-300 dark:stroke-zinc-700"
            strokeWidth="2.5"
            strokeDasharray="3 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Bacaklar & Gövde (diz hafif bükülü -> uzanım) */}
          <path
            d="M96 106 L108 82 L100 60 L106 36"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Ayak */}
          <line
            x1="96"
            y1="106"
            x2="108"
            y2="106"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Atış kolu uzanımı (>155° bırakış) */}
          <path
            d="M106 36 L124 22 L140 12"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Top ve atış yayı */}
          <circle
            cx="154"
            cy="14"
            r="6"
            className="fill-blue-100 stroke-blue-700 dark:fill-blue-950 dark:stroke-blue-400"
            strokeWidth="2"
          />
          <path
            d="M162 12 Q184 6 204 20"
            className="stroke-blue-400 dark:stroke-blue-500"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />
          {/* Baş */}
          <circle
            cx="106"
            cy="24"
            r="6.5"
            className="fill-white stroke-blue-700 dark:fill-zinc-900 dark:stroke-blue-400"
            strokeWidth="2.5"
          />
          {/* Eklem noktaları */}
          <circle cx="108" cy="82" r="3.5" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="100" cy="60" r="3.5" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="106" cy="36" r="3.5" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="124" cy="22" r="3.8" className="fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-900" strokeWidth="1.2" />
          <text
            x="128"
            y="64"
            className="fill-slate-700 dark:fill-zinc-300 text-[9px] font-mono font-semibold"
          >
            Yük: 70°–105°
          </text>
          <text
            x="128"
            y="77"
            className="fill-blue-700 dark:fill-blue-400 text-[9px] font-mono font-semibold"
          >
            Bırakış &gt;155°
          </text>
        </g>
      )}

      {exerciseId === "tennis_serve" && (
        <g>
          {/* Tenis Servisi: Baş üstü temas noktası (dirsek >160°) + takip kılavuzu */}
          {/* Bacaklar & hafif yukarı uzanmış gövde */}
          <path
            d="M90 106 L102 82 L96 60 L106 36"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M96 60 L86 84 L80 106"
            className="stroke-slate-400 dark:stroke-zinc-600"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Tam uzanmış servis kolu (>160°) */}
          <path
            d="M106 36 L122 22 L138 10"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Takip (follow-through) oku (kesikli) */}
          <path
            d="M138 14 Q158 34 140 58"
            className="stroke-slate-400 dark:stroke-zinc-500"
            strokeWidth="1.5"
            strokeDasharray="3 3"
          />
          {/* Raket */}
          <line
            x1="138"
            y1="10"
            x2="148"
            y2="4"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <ellipse
            cx="155"
            cy="8"
            rx="8"
            ry="4.5"
            transform="rotate(-25 155 8)"
            className="fill-blue-50 stroke-blue-700 dark:fill-blue-950/60 dark:stroke-blue-400"
            strokeWidth="2"
          />
          {/* Tenis topu */}
          <circle cx="171" cy="11" r="3" className="fill-blue-700 dark:fill-blue-400" />
          {/* Baş */}
          <circle
            cx="103"
            cy="24"
            r="6.5"
            className="fill-white stroke-blue-700 dark:fill-zinc-900 dark:stroke-blue-400"
            strokeWidth="2.5"
          />
          {/* Eklem noktaları */}
          <circle cx="106" cy="36" r="3.5" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="122" cy="22" r="3.8" className="fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-900" strokeWidth="1.2" />
          <text
            x="128"
            y="78"
            className="fill-slate-700 dark:fill-zinc-300 text-[9px] font-mono font-semibold"
          >
            Temas &gt;160°
          </text>
          <text
            x="128"
            y="91"
            className="fill-slate-500 dark:fill-zinc-400 text-[9px] font-mono font-semibold"
          >
            Takip &lt;145°
          </text>
        </g>
      )}

      {exerciseId === "dart_throw" && (
        <g>
          {/* Dart Atışı: Dik gövde, sabit omuz, dirsek 65°-95° kurulumdan >145° bırakışa */}
          {/* Dik gövde */}
          <path
            d="M84 106 L86 84 L86 62 L88 38"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Arka denge bacağı */}
          <path
            d="M86 62 L74 84 L68 106"
            className="stroke-slate-400 dark:stroke-zinc-600"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Baş */}
          <circle
            cx="88"
            cy="25"
            r="6.5"
            className="fill-white stroke-blue-700 dark:fill-zinc-900 dark:stroke-blue-400"
            strokeWidth="2.5"
          />
          {/* Kurulum fazı ön kolu (kesikli: 65°-95°) */}
          <path
            d="M118 38 L108 20"
            className="stroke-slate-300 dark:stroke-zinc-700"
            strokeWidth="2.8"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
          {/* Bırakış fazı kolu (>145° öne açılım) */}
          <path
            d="M88 38 L118 38 L146 28"
            className="stroke-slate-800 dark:stroke-zinc-200"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Dart ve hedef uçuş hattı */}
          <line
            x1="150"
            y1="26"
            x2="174"
            y2="24"
            className="stroke-blue-700 dark:stroke-blue-400"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <line
            x1="178"
            y1="24"
            x2="212"
            y2="24"
            className="stroke-blue-400 dark:stroke-blue-500"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
          {/* Hedef tahtası temsili */}
          <line
            x1="216"
            y1="14"
            x2="216"
            y2="34"
            className="stroke-slate-400 dark:stroke-zinc-500"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Eklem noktaları */}
          <circle cx="88" cy="38" r="3.8" className="fill-blue-700 dark:fill-blue-400" />
          <circle cx="118" cy="38" r="4" className="fill-slate-900 stroke-white dark:fill-zinc-100 dark:stroke-zinc-900" strokeWidth="1.2" />
          <text
            x="116"
            y="62"
            className="fill-slate-700 dark:fill-zinc-300 text-[9px] font-mono font-semibold"
          >
            Kurulum 65°–95°
          </text>
          <text
            x="116"
            y="75"
            className="fill-blue-700 dark:fill-blue-400 text-[9px] font-mono font-semibold"
          >
            Bırakış &gt;145°
          </text>
        </g>
      )}
    </svg>
  );
}
