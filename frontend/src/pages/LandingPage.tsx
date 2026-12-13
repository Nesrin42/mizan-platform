import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import type { SportKey } from "../types/mizan";

export function LandingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [cntName, setCntName] = useState("");
  const [cntMail, setCntMail] = useState("");
  const [cntOrg, setCntOrg] = useState("");
  const [cntMsg, setCntMsg] = useState("");
  const [contactSent, setContactSent] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);

  const goToStudio = (presetSport?: SportKey) => {
    const query = presetSport ? `?sport=${presetSport}` : "";
    if (user) {
      navigate(`/analysis${query}`);
    } else {
      navigate(`/auth${query}`);
    }
  };

  const handleContactSubmit = () => {
    setContactError(null);
    if (!cntName.trim() || !cntMsg.trim()) {
      setContactError("Lütfen adınızı ve mesajınızı girin.");
      return;
    }
    setContactSent(true);
    setCntName("");
    setCntMail("");
    setCntOrg("");
    setCntMsg("");
  };

  return (
    <div>
      {/* 1. HERO BÖLÜMÜ */}
      <section className="py-[58px] pb-[48px]">
        <div className="mizan-container grid items-center gap-[44px] lg:grid-cols-[1.05fr_1fr]">
          <div>
            <div
              className="font-mono-tech mb-[18px] inline-flex items-center gap-2 rounded-full border px-3 py-[5px] text-[11px] font-semibold"
              style={{
                color: "var(--emerald-dark)",
                backgroundColor: "var(--emerald-soft)",
                borderColor: "var(--emerald-b)",
              }}
            >
              <span className="mizan-dot" />
              <span>SENSÖRSÜZ BİLGİSAYARLI GÖRÜ · 33 EKLEM KİNEMATİĞİ</span>
            </div>

            <h1 className="mb-4 text-[clamp(32px,4vw,50px)] font-extrabold leading-[1.1]">
              Ek cihaz gerekmeden,{" "}
              <span style={{ color: "var(--emerald)" }}>gerçek zamanlı hareket analizi.</span>
            </h1>

            <p className="mb-7 text-[16.5px]" style={{ color: "var(--ink-2)" }}>
              MİZAN, standart bir cihaz kamerası üzerinden sporcunun eklem açılarını, hareket fazlarını ve form
              sapmalarını gerçek zamanlı hesaplar; hatalı tekrarı anında Türkçe sesli yönlendirmeyle düzeltir ve
              haftalık gelişim profilleri oluşturur.
            </p>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => goToStudio()}
                className="mizan-btn mizan-btn-emerald"
              >
                AI Analizi Başlat
              </button>
              <a href="#brans-rehberi" className="mizan-btn mizan-btn-outline">
                Spor Dallarını İncele
              </a>
            </div>
          </div>

          <div
            className="relative aspect-[4/3] overflow-hidden rounded-[18px] border bg-[#0f172a]"
            style={{ borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
          >
            <img
              src="https://images.unsplash.com/photo-1546519638-68e109498ffc?auto=format&fit=crop&w=1100&q=85"
              alt="MİZAN Basketbol Serbest Atış Analizi"
              className="block h-full w-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(10,13,18,0.22) 0%, rgba(10,13,18,0.05) 45%, rgba(10,13,18,0.6) 100%)",
              }}
            />

            <div className="font-mono-tech absolute left-4 top-4 inline-flex items-center gap-[7px] rounded-full bg-[rgba(10,13,18,0.76)] px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur-md">
              <span className="mizan-dot" />
              <span>OPTİK TAKİP AKTİF · 60 FPS</span>
            </div>

            <div className="glass-card right-4 top-4 min-w-[190px]">
              <span className="font-mono-tech block text-[10px] font-bold" style={{ color: "var(--ink-3)" }}>
                EKLEM KİNEMATİĞİ
              </span>
              <div className="flex items-center justify-between gap-2">
                <strong className="text-[22px] font-extrabold">92°</strong>
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-semibold"
                  style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                >
                  İdeal Aralık
                </span>
              </div>
              <span className="text-[11.5px]" style={{ color: "var(--ink-2)" }}>
                Omuz – Dirsek – Bilek Hizası
              </span>
            </div>

            <div className="glass-card bottom-4 left-4 right-4 flex items-center gap-3">
              <div
                className="grid h-[44px] w-[44px] shrink-0 place-items-center rounded-[11px] text-[15px] font-extrabold text-white"
                style={{ backgroundColor: "var(--emerald)" }}
              >
                %96
              </div>
              <div>
                <span className="font-mono-tech block text-[10px] font-bold" style={{ color: "var(--ink-3)" }}>
                  ANLIK FORM DOĞRULUĞU
                </span>
                <div className="text-[13px] font-medium">
                  “Atış kolu dirsek hizası dengeli, çıkış açısı onaylandı.”
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 4'lü Kanıt Şeridi */}
        <div className="mizan-container">
          <div className="mt-11 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="rounded-xl border px-5 py-[18px]"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <span className="font-display mb-0.5 block text-[22px] font-extrabold">&lt; 35 ms</span>
              <span className="text-[13px]" style={{ color: "var(--ink-3)" }}>
                Tarayıcı içi kare işleme gecikmesi
              </span>
            </div>
            <div
              className="rounded-xl border px-5 py-[18px]"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <span className="font-display mb-0.5 block text-[22px] font-extrabold">33 Nokta</span>
              <span className="text-[13px]" style={{ color: "var(--ink-3)" }}>
                Tam vücut 3B eklem koordinat çıkarımı
              </span>
            </div>
            <div
              className="rounded-xl border px-5 py-[18px]"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <span className="font-display mb-0.5 block text-[22px] font-extrabold">Yerel İşleme</span>
              <span className="text-[13px]" style={{ color: "var(--ink-3)" }}>
                Sunucuya görüntü aktarımı olmadan gizlilik
              </span>
            </div>
            <div
              className="rounded-xl border px-5 py-[18px]"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <span className="font-display mb-0.5 block text-[22px] font-extrabold">6 Branş</span>
              <span className="text-[13px]" style={{ color: "var(--ink-3)" }}>
                3 Kuvvet + 3 Teknik branş modülü
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 4 ADIMLI BASİT ANTRENMAN DENEYİMİ */}
      <section
        id="nasil-calisir"
        className="border-t py-[76px]"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="mizan-container">
          <div
            className="mb-8 grid items-end gap-8 border-b pb-8 lg:grid-cols-[1.15fr_0.85fr]"
            style={{ borderColor: "var(--border)" }}
          >
            <div>
              <span className="eyebrow-line">NASIL ÇALIŞIR</span>
              <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold leading-[1.15]">
                Basit bir antrenman deneyimi.
              </h2>
            </div>
            <p className="text-[15.5px]" style={{ color: "var(--ink-2)" }}>
              Hedeflenen deneyim, sporcunun antrenmana odaklanmasını ve sonrasında gelişimini değerlendirmesini
              kolaylaştırır.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                kicker: "01 — SEÇ",
                title: "Hareketini belirle",
                desc: "Spor dalını veya egzersiz türünü seç.",
              },
              {
                kicker: "02 — KONUMLAN",
                title: "Kameranı hazırla",
                desc: "Uygun açı ve mesafede kadraja yerleş.",
              },
              {
                kicker: "03 — UYGULA",
                title: "Antrenmanını yap",
                desc: "Hareket verilerinin gerçek zamanlı değerlendirilmesi hedeflenir.",
              },
              {
                kicker: "04 — GELİŞ",
                title: "Sonuçlarını incele",
                desc: "Özet göstergelerle gelişimini takip et.",
              },
            ].map((step) => (
              <div
                key={step.kicker}
                className="border-t-2 pt-4 transition-colors hover:border-[var(--blue)]"
                style={{ borderTopColor: "var(--border)" }}
              >
                <span
                  className="font-mono-tech mb-2.5 block text-[11px] font-bold tracking-[0.05em]"
                  style={{ color: "var(--blue)" }}
                >
                  {step.kicker}
                </span>
                <h3 className="mb-1.5 text-[17px] font-bold">{step.title}</h3>
                <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. KULLANICILAR: SPORCU VE ANTRENÖR İÇİN TASARLANDI */}
      <section id="kimler-icin" className="border-t py-[76px]" style={{ borderColor: "var(--border)" }}>
        <div className="mizan-container">
          <span className="eyebrow-line">KULLANICILAR</span>
          <h2 className="text-[clamp(28px,3.4vw,40px)] font-extrabold leading-[1.15]">
            Sporcu ve antrenör için tasarlandı.
          </h2>

          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <article
              className="flex flex-col justify-between gap-5 rounded-2xl border p-[30px]"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div>
                <span className="eyebrow-line">BİREYSEL KULLANIM</span>
                <h3 className="mb-2 text-[23px] font-extrabold">Sporcular</h3>
                <p className="mb-4 text-[15px]" style={{ color: "var(--ink-2)" }}>
                  Antrenman alışkanlığını daha bilinçli takip etmek isteyen sporcular için.
                </p>
                <ul
                  className="audience-list flex list-none flex-col gap-[9px] text-[14px]"
                  style={{ color: "var(--ink-2)" }}
                >
                  <li>Hareket ve egzersiz geçmişi</li>
                  <li>Teknik gelişim göstergeleri</li>
                  <li>Türkçe anlık sesli form geri bildirimi</li>
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => goToStudio()}
                  className="mizan-btn mizan-btn-outline"
                >
                  Bireysel Analize Başla →
                </button>
              </div>
            </article>

            <article
              className="flex flex-col justify-between gap-5 rounded-2xl border p-[30px]"
              style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
            >
              <div>
                <span className="eyebrow-line">TAKIM VE KURUM KULLANIMI</span>
                <h3 className="mb-2 text-[23px] font-extrabold">Antrenörler &amp; kulüpler</h3>
                <p className="mb-4 text-[15px]" style={{ color: "var(--ink-2)" }}>
                  Sporcu gelişimini düzenli takip etmek ve antrenman çıktılarını değerlendirmek isteyen ekipler için.
                </p>
                <ul
                  className="audience-list flex list-none flex-col gap-[9px] text-[14px]"
                  style={{ color: "var(--ink-2)" }}
                >
                  <li>Sporcu ve grup takibi</li>
                  <li>Karşılaştırmalı ilerleme raporları ve CSV dışa aktarma</li>
                  <li>Standart kamera ile saha içi hızlı kurulum</li>
                </ul>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => goToStudio()}
                  className="mizan-btn mizan-btn-dark"
                >
                  Sporcu Profillerini Aç →
                </button>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 4. 3'ERLİ AYRILMIŞ SPOR DALLARI VE EGZERSİZLER REHBERİ (ORİJİNAL SVG DİYAGRAMLARLA) */}
      <section
        id="brans-rehberi"
        className="border-t py-[76px]"
        style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
      >
        <div className="mizan-container">
          <div className="mb-9 max-w-[680px]">
            <span className="eyebrow-line">SPOR DALLARI VE EGZERSİZ MODÜLLERİ</span>
            <h2 className="my-1.5 mb-3 text-[32px] font-extrabold">
              İki Ana Disiplinde Altı Özelleştirilmiş Biyomekanik Modül
            </h2>
            <p className="text-[16px]" style={{ color: "var(--ink-2)" }}>
              Her kategori 3 temel hareketten oluşur. Kinematik diyagramlardan izlenen eklem zincirini inceleyip
              doğrudan analiz stüdyosunu başlatabilirsiniz.
            </p>
          </div>

          {/* KATEGORİ 1: KUVVET VE MERKEZ BÖLGE (3) */}
          <div className="mb-[38px]">
            <div
              className="mb-[18px] flex flex-wrap items-center justify-between gap-2.5 border-b pb-3"
              style={{ borderColor: "var(--border)" }}
            >
              <h3 className="flex items-center gap-2.5 text-[18px] font-bold">
                1. Kuvvet ve Merkez Bölge Egzersizleri{" "}
                <span
                  className="font-mono-tech rounded-full px-[9px] py-[3px] text-[11px] font-bold"
                  style={{ color: "var(--blue)", backgroundColor: "var(--blue-soft)" }}
                >
                  3 MODÜL
                </span>
              </h3>
              <span className="text-[13px]" style={{ color: "var(--ink-3)" }}>
                Vücut ağırlığı kontrolü ve omurga stabilizasyonu
              </span>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              {/* ŞINAV */}
              <article
                className="flex flex-col justify-between gap-4 rounded-[14px] border p-[22px] transition-colors hover:border-[var(--emerald)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div>
                  <div
                    className="relative mb-3.5 grid h-[112px] place-items-center overflow-hidden rounded-[10px] border"
                    style={{ backgroundColor: "var(--viewport)", borderColor: "var(--border)" }}
                  >
                    <svg viewBox="0 0 280 110" fill="none" className="block h-full w-full">
                      <line x1="24" y1="92" x2="256" y2="92" stroke="var(--border-2)" strokeWidth="1.5" />
                      <line x1="56" y1="88" x2="124" y2="66" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="124" y1="66" x2="196" y2="44" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <circle cx="216" cy="38" r="7" fill="var(--bone)" />
                      <path d="M 183 56 A 18 18 0 0 0 186 76" stroke="#10b981" strokeWidth="5" strokeOpacity="0.35" />
                      <line x1="196" y1="44" x2="174" y2="68" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="174" y1="68" x2="198" y2="90" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <circle cx="56" cy="88" r="3.5" fill="var(--blue)" />
                      <circle cx="124" cy="66" r="3.5" fill="var(--blue)" />
                      <circle cx="196" cy="44" r="4" fill="var(--blue)" />
                      <circle cx="174" cy="68" r="5" fill="#10b981" stroke="var(--surface)" strokeWidth="1.5" />
                      <circle cx="198" cy="90" r="4" fill="var(--blue)" />
                      <text x="134" y="72" fill="#10b981" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">
                        85°
                      </text>
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Şınav (Push-up)</h3>
                    <span
                      className="font-mono-tech rounded-md px-2.5 py-1 text-[12px] font-bold"
                      style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                    >
                      75° – 95°
                    </span>
                  </div>
                  <div className="font-mono-tech my-1 mb-2 text-[12px]" style={{ color: "var(--blue)" }}>
                    Eklem Zinciri: Omuz – Dirsek – Bilek
                  </div>
                  <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                    Alt tepe noktasındaki dirsek bükülme derinliğini ölçer; yeterli derinliğe inmeyen yarım
                    tekrarları otomatik eler.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStudio("pushup")}
                  className="mizan-btn mizan-btn-outline"
                >
                  Şınav Analizini Başlat →
                </button>
              </article>

              {/* MEKİK */}
              <article
                className="flex flex-col justify-between gap-4 rounded-[14px] border p-[22px] transition-colors hover:border-[var(--emerald)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div>
                  <div
                    className="relative mb-3.5 grid h-[112px] place-items-center overflow-hidden rounded-[10px] border"
                    style={{ backgroundColor: "var(--viewport)", borderColor: "var(--border)" }}
                  >
                    <svg viewBox="0 0 280 110" fill="none" className="block h-full w-full">
                      <line x1="24" y1="92" x2="256" y2="92" stroke="var(--border-2)" strokeWidth="1.5" />
                      <line x1="174" y1="54" x2="216" y2="90" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <path d="M 114 68 A 20 20 0 0 1 146 72" stroke="#10b981" strokeWidth="5" strokeOpacity="0.35" />
                      <line x1="86" y1="42" x2="132" y2="88" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="132" y1="88" x2="174" y2="54" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <circle cx="72" cy="30" r="7" fill="var(--bone)" />
                      <circle cx="86" cy="42" r="4" fill="var(--blue)" />
                      <circle cx="132" cy="88" r="5" fill="#10b981" stroke="var(--surface)" strokeWidth="1.5" />
                      <circle cx="174" cy="54" r="4" fill="var(--blue)" />
                      <circle cx="216" cy="90" r="3.5" fill="var(--blue)" />
                      <text x="122" y="56" fill="#10b981" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">
                        45°
                      </text>
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Mekik (Sit-up)</h3>
                    <span
                      className="font-mono-tech rounded-md px-2.5 py-1 text-[12px] font-bold"
                      style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                    >
                      35° – 55°
                    </span>
                  </div>
                  <div className="font-mono-tech my-1 mb-2 text-[12px]" style={{ color: "var(--blue)" }}>
                    Eklem Zinciri: Omuz – Kalça – Diz
                  </div>
                  <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                    Gövdenin üst bacağa kapanış açısını takip ederek karın kası aktivasyon sınırını doğrular ve
                    boyun çekişini önler.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStudio("situp")}
                  className="mizan-btn mizan-btn-outline"
                >
                  Mekik Analizini Başlat →
                </button>
              </article>

              {/* PLANK */}
              <article
                className="flex flex-col justify-between gap-4 rounded-[14px] border p-[22px] transition-colors hover:border-[var(--emerald)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div>
                  <div
                    className="relative mb-3.5 grid h-[112px] place-items-center overflow-hidden rounded-[10px] border"
                    style={{ backgroundColor: "var(--viewport)", borderColor: "var(--border)" }}
                  >
                    <svg viewBox="0 0 280 110" fill="none" className="block h-full w-full">
                      <line x1="24" y1="92" x2="256" y2="92" stroke="var(--border-2)" strokeWidth="1.5" />
                      <line x1="196" y1="58" x2="198" y2="88" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="198" y1="88" x2="224" y2="88" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <circle cx="218" cy="54" r="7" fill="var(--bone)" />
                      <line x1="56" y1="82" x2="196" y2="58" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="56" y1="74" x2="196" y2="50" stroke="#10b981" strokeWidth="1.2" strokeDasharray="4 3" />
                      <circle cx="56" cy="82" r="4" fill="var(--blue)" />
                      <circle cx="126" cy="70" r="5" fill="#10b981" stroke="var(--surface)" strokeWidth="1.5" />
                      <circle cx="196" cy="58" r="4" fill="var(--blue)" />
                      <text x="112" y="46" fill="#10b981" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">
                        176°
                      </text>
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Plank (Stabilizasyon)</h3>
                    <span
                      className="font-mono-tech rounded-md px-2.5 py-1 text-[12px] font-bold"
                      style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                    >
                      170° – 180°
                    </span>
                  </div>
                  <div className="font-mono-tech my-1 mb-2 text-[12px]" style={{ color: "var(--blue)" }}>
                    Eklem Zinciri: Omuz – Kalça – Ayak Bileği
                  </div>
                  <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                    Omuz, kalça ve ayak bileği ekseninin düz çizgi hizasını koruyup korumadığını denetler; bel
                    çökmesini uyarır.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStudio("plank")}
                  className="mizan-btn mizan-btn-outline"
                >
                  Plank Analizini Başlat →
                </button>
              </article>
            </div>
          </div>

          {/* KATEGORİ 2: TEKNİK VE HEDEF BRANŞLARI (3) */}
          <div>
            <div
              className="mb-[18px] flex flex-wrap items-center justify-between gap-2.5 border-b pb-3"
              style={{ borderColor: "var(--border)" }}
            >
              <h3 className="flex items-center gap-2.5 text-[18px] font-bold">
                2. Teknik ve Hedef Branşları{" "}
                <span
                  className="font-mono-tech rounded-full px-[9px] py-[3px] text-[11px] font-bold"
                  style={{ color: "var(--blue)", backgroundColor: "var(--blue-soft)" }}
                >
                  3 MODÜL
                </span>
              </h3>
              <span className="text-[13px]" style={{ color: "var(--ink-3)" }}>
                Üst ekstremite açısı, uzanım yüksekliği ve atış kararlılığı
              </span>
            </div>

            <div className="grid gap-5 lg:grid-cols-3">
              {/* BASKETBOL */}
              <article
                className="flex flex-col justify-between gap-4 rounded-[14px] border p-[22px] transition-colors hover:border-[var(--emerald)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div>
                  <div
                    className="relative mb-3.5 grid h-[112px] place-items-center overflow-hidden rounded-[10px] border"
                    style={{ backgroundColor: "var(--viewport)", borderColor: "var(--border)" }}
                  >
                    <svg viewBox="0 0 280 110" fill="none" className="block h-full w-full">
                      <circle cx="124" cy="24" r="7" fill="var(--bone)" />
                      <line x1="124" y1="33" x2="124" y2="76" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="124" y1="76" x2="116" y2="100" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="124" y1="76" x2="134" y2="100" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <path d="M 142 44 A 16 16 0 0 0 156 32" stroke="#10b981" strokeWidth="5" strokeOpacity="0.35" />
                      <line x1="124" y1="42" x2="158" y2="46" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="158" y1="46" x2="156" y2="18" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <circle cx="156" cy="11" r="5.5" stroke="var(--amber)" strokeWidth="1.8" fill="none" />
                      <circle cx="124" cy="42" r="4" fill="var(--blue)" />
                      <circle cx="158" cy="46" r="5" fill="#10b981" stroke="var(--surface)" strokeWidth="1.5" />
                      <circle cx="156" cy="18" r="4" fill="var(--blue)" />
                      <text x="168" y="48" fill="#10b981" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">
                        95°
                      </text>
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Basketbol Serbest Atış</h3>
                    <span
                      className="font-mono-tech rounded-md px-2.5 py-1 text-[12px] font-bold"
                      style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                    >
                      85° – 105°
                    </span>
                  </div>
                  <div className="font-mono-tech my-1 mb-2 text-[12px]" style={{ color: "var(--blue)" }}>
                    Eklem Zinciri: Omuz – Dirsek – Bilek
                  </div>
                  <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                    Atış kolunun hazırlık fazındaki dirsek açısını ve L-formu hizasını ölçerek her atışta
                    tekrarlanabilir mekanik tutarlılık sağlar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStudio("basketball")}
                  className="mizan-btn mizan-btn-outline"
                >
                  Basketbol Analizini Başlat →
                </button>
              </article>

              {/* TENİS */}
              <article
                className="flex flex-col justify-between gap-4 rounded-[14px] border p-[22px] transition-colors hover:border-[var(--emerald)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div>
                  <div
                    className="relative mb-3.5 grid h-[112px] place-items-center overflow-hidden rounded-[10px] border"
                    style={{ backgroundColor: "var(--viewport)", borderColor: "var(--border)" }}
                  >
                    <svg viewBox="0 0 280 110" fill="none" className="block h-full w-full">
                      <circle cx="122" cy="36" r="7" fill="var(--bone)" />
                      <line x1="122" y1="45" x2="120" y2="82" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="120" y1="82" x2="112" y2="102" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="120" y1="82" x2="130" y2="102" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="122" y1="50" x2="144" y2="30" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="144" y1="30" x2="162" y2="12" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="162" y1="12" x2="174" y2="4" stroke="var(--blue)" strokeWidth="2" strokeLinecap="round" />
                      <circle cx="182" cy="8" r="3" fill="#10b981" />
                      <circle cx="122" cy="50" r="4" fill="var(--blue)" />
                      <circle cx="144" cy="30" r="5" fill="#10b981" stroke="var(--surface)" strokeWidth="1.5" />
                      <circle cx="162" cy="12" r="4" fill="var(--blue)" />
                      <text x="155" y="38" fill="#10b981" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">
                        165°
                      </text>
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Tenis Servisi</h3>
                    <span
                      className="font-mono-tech rounded-md px-2.5 py-1 text-[12px] font-bold"
                      style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                    >
                      155° – 175°
                    </span>
                  </div>
                  <div className="font-mono-tech my-1 mb-2 text-[12px]" style={{ color: "var(--blue)" }}>
                    Eklem Zinciri: Omuz – Dirsek – Bilek
                  </div>
                  <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                    Topla buluşma (impact) anındaki dikey kol uzanımını hesaplar; erken dirsek kırılmalarını
                    tespit ederek servis açısını optimize eder.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStudio("tennis")}
                  className="mizan-btn mizan-btn-outline"
                >
                  Tenis Analizini Başlat →
                </button>
              </article>

              {/* DART */}
              <article
                className="flex flex-col justify-between gap-4 rounded-[14px] border p-[22px] transition-colors hover:border-[var(--emerald)]"
                style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
              >
                <div>
                  <div
                    className="relative mb-3.5 grid h-[112px] place-items-center overflow-hidden rounded-[10px] border"
                    style={{ backgroundColor: "var(--viewport)", borderColor: "var(--border)" }}
                  >
                    <svg viewBox="0 0 280 110" fill="none" className="block h-full w-full">
                      <circle cx="112" cy="26" r="7" fill="var(--bone)" />
                      <line x1="112" y1="35" x2="112" y2="78" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="112" y1="78" x2="106" y2="100" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="112" y1="78" x2="120" y2="100" stroke="var(--bone)" strokeWidth="3.2" strokeLinecap="round" />
                      <line x1="112" y1="44" x2="148" y2="44" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="148" y1="44" x2="136" y2="18" stroke="#10b981" strokeWidth="3.8" strokeLinecap="round" />
                      <line x1="136" y1="18" x2="162" y2="16" stroke="var(--blue)" strokeWidth="2" strokeLinecap="round" />
                      <line x1="168" y1="16" x2="196" y2="16" stroke="var(--blue)" strokeWidth="1.2" strokeDasharray="3 3" />
                      <circle cx="112" cy="44" r="4" fill="var(--blue)" />
                      <circle cx="148" cy="44" r="5" fill="#10b981" stroke="var(--surface)" strokeWidth="1.5" />
                      <circle cx="136" cy="18" r="4" fill="var(--blue)" />
                      <text x="158" y="48" fill="#10b981" fontFamily="JetBrains Mono, monospace" fontSize="11" fontWeight="700">
                        90°
                      </text>
                    </svg>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[18px] font-bold">Dart Atışı</h3>
                    <span
                      className="font-mono-tech rounded-md px-2.5 py-1 text-[12px] font-bold"
                      style={{ color: "var(--emerald-dark)", backgroundColor: "var(--emerald-soft)" }}
                    >
                      80° – 100°
                    </span>
                  </div>
                  <div className="font-mono-tech my-1 mb-2 text-[12px]" style={{ color: "var(--blue)" }}>
                    Eklem Zinciri: Omuz – Dirsek – Bilek
                  </div>
                  <p className="text-[14px]" style={{ color: "var(--ink-2)" }}>
                    Geri çekiş fazında ön kol açısını ve omuz ekseni sabitliğini izler; gereksiz dirsek
                    düşüşlerini anında sesli olarak bildirir.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => goToStudio("dart")}
                  className="mizan-btn mizan-btn-outline"
                >
                  Dart Analizini Başlat →
                </button>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* 5. HAKKIMIZDA VE İLETİŞİM FORMU */}
      <section id="hakkimizda" className="border-t py-[76px]" style={{ borderColor: "var(--border)" }}>
        <div className="mizan-container grid items-start gap-7 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="eyebrow-line">HAKKIMIZDA &amp; VİZYON</span>
            <h2 className="my-1.5 mb-3 text-[30px] font-extrabold">
              Biyomekanik Ölçümü Her Sporcu İçin Erişilebilir Kılıyoruz
            </h2>
            <p className="mb-4 text-[15.5px]" style={{ color: "var(--ink-2)" }}>
              MİZAN, yüksek maliyetli laboratuvar kameralarına veya giyilebilir hareket sensörlerine ihtiyaç
              duymadan, yalnızca standart bir cihaz kamerasıyla profesyonel düzeyde kinematik geri bildirim
              sunmak amacıyla geliştirilen yerli bir spor teknolojisi platformudur.
            </p>
            <div className="mt-[18px] grid gap-3 sm:grid-cols-2">
              <div
                className="rounded-[14px] border p-5"
                style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
              >
                <span className="font-mono-tech text-[11px] font-semibold" style={{ color: "var(--blue)" }}>
                  BİLİMSEL ALTYAPI
                </span>
                <h3 className="my-1 text-[16px] font-bold">Vektör Kinematiği</h3>
                <p className="m-0 text-[13px]" style={{ color: "var(--ink-2)" }}>
                  33 eklem düğümü üzerinden gerçek zamanlı açı ve simetri hesaplaması.
                </p>
              </div>
              <div
                className="rounded-[14px] border p-5"
                style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
              >
                <span className="font-mono-tech text-[11px] font-semibold" style={{ color: "var(--emerald)" }}>
                  GİZLİLİK İLKESİ
                </span>
                <h3 className="my-1 text-[16px] font-bold">Uç Cihazda İşleme</h3>
                <p className="m-0 text-[13px]" style={{ color: "var(--ink-2)" }}>
                  Sporcu görüntüleri sunucuya yüklenmez, tarayıcıda anlık işlenir.
                </p>
              </div>
            </div>
          </div>

          <div
            id="iletisim"
            className="flex flex-col gap-3.5 rounded-2xl border p-[26px]"
            style={{ backgroundColor: "var(--surface)", borderColor: "var(--border)" }}
          >
            <span className="eyebrow-line">İLETİŞİM VE DESTEK</span>
            <h3 className="text-[21px] font-bold">Kulüp, Akademi ve Destek Talepleri</h3>
            <p className="text-[13.5px]" style={{ color: "var(--ink-2)" }}>
              Demo talepleri, yeni branş önerileri veya teknik destek için bizimle iletişime geçebilirsiniz.
            </p>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={cntName}
                onChange={(e) => setCntName(e.target.value)}
                placeholder="Adınız Soyadınız"
                className="w-full rounded-lg border px-[13px] py-[10px] text-[13.5px] outline-none"
                style={{
                  backgroundColor: "var(--elevated)",
                  borderColor: "var(--border-2)",
                  color: "var(--ink)",
                }}
              />
              <input
                type="email"
                value={cntMail}
                onChange={(e) => setCntMail(e.target.value)}
                placeholder="E-posta Adresiniz"
                className="w-full rounded-lg border px-[13px] py-[10px] text-[13.5px] outline-none"
                style={{
                  backgroundColor: "var(--elevated)",
                  borderColor: "var(--border-2)",
                  color: "var(--ink)",
                }}
              />
            </div>

            <input
              type="text"
              value={cntOrg}
              onChange={(e) => setCntOrg(e.target.value)}
              placeholder="Kurum / Spor Kulübü (İsteğe bağlı)"
              className="w-full rounded-lg border px-[13px] py-[10px] text-[13.5px] outline-none"
              style={{
                backgroundColor: "var(--elevated)",
                borderColor: "var(--border-2)",
                color: "var(--ink)",
              }}
            />

            <textarea
              value={cntMsg}
              onChange={(e) => setCntMsg(e.target.value)}
              placeholder="Mesajınızı veya talebinizi yazın..."
              className="min-h-[96px] w-full resize-y rounded-lg border px-[13px] py-[10px] text-[13.5px] outline-none"
              style={{
                backgroundColor: "var(--elevated)",
                borderColor: "var(--border-2)",
                color: "var(--ink)",
              }}
            />

            <button
              type="button"
              onClick={handleContactSubmit}
              className="mizan-btn mizan-btn-dark"
            >
              Mesajı Gönder
            </button>

            {contactError && (
              <div className="text-[13px] font-semibold" style={{ color: "var(--red)" }}>
                {contactError}
              </div>
            )}
            {contactSent && (
              <div className="text-[13px] font-semibold" style={{ color: "var(--emerald-dark)" }}>
                Mesajınız alındı. Ekibimiz en kısa sürede dönüş sağlayacaktır.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
