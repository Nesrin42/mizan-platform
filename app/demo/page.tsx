"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, useSyncExternalStore } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { EXERCISE_LIST } from "@/lib/exercises";

interface DemoSubmission {
  id: string;
  createdAtIso: string;
  fullName: string;
  email: string;
  phone: string;
  organization: string;
  sector: string;
  plan: string;
  athleteScale: string;
  selectedModules: string[];
  notes: string;
}

const DEMO_STORAGE_KEY = "mizan_demo_requests_v1";
const DEMO_EVENT = "mizan-demo-requests-change";

function subscribeDemoCount(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(DEMO_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(DEMO_EVENT, callback);
  };
}

function getDemoCountSnapshot(): number {
  try {
    const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function getDemoCountServerSnapshot(): number {
  return 0;
}

const SECTOR_OPTIONS = [
  { id: "clubs", label: "Spor Kulübü / Altyapı Akademisi" },
  { id: "clinics", label: "Fizyoterapi / Rehabilitasyon Kliniği" },
  { id: "studios", label: "Performans / Antrenman Stüdyosu" },
  { id: "labs", label: "Üniversite / Spor Bilimleri Laboratuvarı" },
];

const PLAN_OPTIONS = [
  { id: "studio", label: "Stüdyo & Uzman" },
  { id: "club", label: "Kulüp & Klinik Pro" },
  { id: "enterprise", label: "Kurumsal & Çok Şubeli" },
];

const SCALE_OPTIONS = [
  "1 - 25 Sporcu / Danışan",
  "26 - 100 Sporcu / Danışan",
  "101 - 300 Sporcu / Danışan",
  "300+ Çoklu Takım / Şube",
];

function DemoFormContent() {
  const searchParams = useSearchParams();
  const initialPlan = searchParams.get("plan") ?? "club";
  const initialSector = searchParams.get("sektor") ?? "clubs";

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [organization, setOrganization] = useState("");
  const [sector, setSector] = useState(
    SECTOR_OPTIONS.some((s) => s.id === initialSector) ? initialSector : "clubs"
  );
  const [plan, setPlan] = useState(
    PLAN_OPTIONS.some((p) => p.id === initialPlan) ? initialPlan : "club"
  );
  const [athleteScale, setAthleteScale] = useState(SCALE_OPTIONS[1]);
  const [selectedModules, setSelectedModules] = useState<string[]>([
    "pushup",
    "plank",
  ]);
  const [notes, setNotes] = useState("");
  const [kvkkAccepted, setKvkkAccepted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<DemoSubmission | null>(null);
  const savedCount = useSyncExternalStore(
    subscribeDemoCount,
    getDemoCountSnapshot,
    getDemoCountServerSnapshot
  );

  const toggleModule = (id: string) => {
    setSelectedModules((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim() || !organization.trim()) {
      setErrorMsg("Lütfen ad soyad ve kurum/kulüp adı alanlarını doldurun.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      setErrorMsg("Lütfen geçerli bir kurumsal e-posta adresi girin.");
      return;
    }

    if (selectedModules.length === 0) {
      setErrorMsg("Lütfen ilgilendiğiniz en az bir egzersiz veya branş modülü seçin.");
      return;
    }

    if (!kvkkAccepted) {
      setErrorMsg("Devam etmek için KVKK aydınlatma onayını işaretlemeniz gerekir.");
      return;
    }

    const payload = {
      fullName: fullName.trim(),
      email: email.trim(),
      phone: phone.trim(),
      organization: organization.trim(),
      sector,
      plan,
      athleteScale,
      selectedModules,
      notes: notes.trim(),
    };

    let entry: DemoSubmission = {
      id: `demo_${Date.now()}`,
      createdAtIso: new Date().toISOString(),
      ...payload,
    };

    try {
      const res = await fetch("/api/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const json = (await res.json()) as { request?: DemoSubmission };
        if (json.request) {
          entry = json.request;
        }
      }
    } catch {
      // Sunucu erişilemezse yerel yedekle devam et
    }

    try {
      const raw = window.localStorage.getItem(DEMO_STORAGE_KEY);
      const existing: DemoSubmission[] = raw ? JSON.parse(raw) : [];
      const next = [entry, ...(Array.isArray(existing) ? existing : [])];
      window.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new Event(DEMO_EVENT));
    } catch {
      // Non-fatal in restricted storage environments
    }

    setSubmitted(entry);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      {/* Üst Başlık */}
      <div className="border-b border-slate-200/90 pb-6 dark:border-zinc-800">
        <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-semibold text-orange-700 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-300">
          <Building2 className="h-3.5 w-3.5" />
          <span>Kurumsal Demo & Pilot Kurulum</span>
        </div>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-zinc-50">
          Kurumunuz için canlı MİZAN tanıtımı planlayın
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-zinc-400">
          Kulübünüzün, kliniğinizin veya performans merkezinizin branşlarına
          uygun değerlendirme akışını birlikte kurgulayalım.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Sol: Form veya Başarı Kartı */}
        <div className="lg:col-span-8">
          {submitted ? (
            <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-xs sm:p-8 dark:border-emerald-500/30 dark:bg-[#18181B]">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>

              <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-zinc-50">
                Kurumsal demo talebiniz kaydedildi
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400">
                Talebinizin özeti aşağıdadır. Dilerseniz hemen canlı analiz
                stüdyosunu test etmeye geçebilirsiniz.
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/80 p-4 text-xs sm:grid-cols-2 dark:border-zinc-800 dark:bg-[#121216]">
                <div>
                  <dt className="text-slate-500 dark:text-zinc-400">Kurum</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-zinc-100">
                    {submitted.organization}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-zinc-400">Yetkili</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-zinc-100">
                    {submitted.fullName} ({submitted.email})
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-zinc-400">Paket & Ölçek</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-zinc-100">
                    {PLAN_OPTIONS.find((p) => p.id === submitted.plan)?.label} •{" "}
                    {submitted.athleteScale}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-zinc-400">Seçilen Modüller</dt>
                  <dd className="mt-0.5 font-semibold text-slate-900 dark:text-zinc-100">
                    {submitted.selectedModules
                      .map(
                        (id) =>
                          EXERCISE_LIST.find((ex) => ex.id === id)?.label ?? id
                      )
                      .join(", ")}
                  </dd>
                </div>
              </dl>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  href="/analiz"
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                >
                  <span>Canlı Analiz Stüdyosunu Test Et</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setSubmitted(null)}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  Yeni Talep Oluştur
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              noValidate
              className="space-y-6 rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs sm:p-8 dark:border-zinc-800 dark:bg-[#18181B]"
            >
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300"
                >
                  {errorMsg}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Ad Soyad *
                  </span>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Örn. Ahmet Kaya"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Kurumsal E-posta *
                  </span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="ad@kurumunuz.com"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Kurum / Kulüp / Klinik Adı *
                  </span>
                  <input
                    type="text"
                    required
                    value={organization}
                    onChange={(e) => setOrganization(e.target.value)}
                    placeholder="Örn. Anadolu Performans Akademisi"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  />
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Telefon (Opsiyonel)
                  </span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Kurum Türü
                  </span>
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  >
                    {SECTOR_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    İlgilenilen Paket
                  </span>
                  <select
                    value={plan}
                    onChange={(e) => setPlan(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  >
                    {PLAN_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1.5 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Aktif Sporcu / Danışan Ölçeği
                  </span>
                  <select
                    value={athleteScale}
                    onChange={(e) => setAthleteScale(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5 text-xs font-medium text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                  >
                    {SCALE_OPTIONS.map((scale) => (
                      <option key={scale} value={scale}>
                        {scale}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-700 dark:text-zinc-200">
                  Öncelikli Analiz Modülleri *
                </span>
                <div className="flex flex-wrap gap-2">
                  {EXERCISE_LIST.map((ex) => {
                    const checked = selectedModules.includes(ex.id);
                    return (
                      <button
                        key={ex.id}
                        type="button"
                        onClick={() => toggleModule(ex.id)}
                        className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          checked
                            ? "border-orange-400 bg-orange-50 text-orange-700 dark:border-cyan-500/60 dark:bg-cyan-500/15 dark:text-cyan-300"
                            : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                        }`}
                      >
                        {ex.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block space-y-1.5 text-xs">
                <span className="font-semibold text-slate-700 dark:text-zinc-200">
                  İhtiyaç ve Kullanım Notunuz (Opsiyonel)
                </span>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Pilot tarih hedefiniz, cihaz düzeniniz veya özel beklentileriniz..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-orange-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus:border-cyan-400"
                />
              </label>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-zinc-400">
                <input
                  type="checkbox"
                  checked={kvkkAccepted}
                  onChange={(e) => setKvkkAccepted(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-orange-500 dark:accent-cyan-500"
                />
                <span>
                  Demo görüşmesi planlanması amacıyla iletişim bilgilerimin{" "}
                  <Link
                    href="/gizlilik"
                    className="font-semibold text-blue-700 underline dark:text-cyan-400"
                  >
                    KVKK ve Veri Güvenliği
                  </Link>{" "}
                  ilkeleri kapsamında kaydedilmesini onaylıyorum.
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-500 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-orange-600 dark:bg-cyan-500 dark:text-zinc-950 dark:hover:bg-cyan-400"
                >
                  <span>Kurumsal Demo Talebi Gönder</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                {savedCount > 0 && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                    Bu cihazda kayıtlı demo talebi: {savedCount}
                  </span>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Sağ: Kurumsal Güven & Süreç Özeti */}
        <aside className="space-y-4 lg:col-span-4">
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#18181B]">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-50">
              Demo Oturumunda Neler Gösterilir?
            </h2>
            <ul className="mt-4 space-y-3 text-xs text-slate-600 dark:text-zinc-400">
              <li className="flex items-start gap-2.5">
                <ClipboardCheck className="mt-0.5 h-4 w-4 shrink-0 text-orange-500 dark:text-cyan-400" />
                <span>
                  Kurumunuzun branşına göre canlı şınav, mekik, plank veya atış/servis ölçüm demosu
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-amber-400" />
                <span>
                  Eşzamanlı 2B + 3B iskelet takibi ve Türkçe sesli geri bildirim akışı
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Örnek Türkçe PDF oturum raporu ve cihaz içi KVKK mimari incelemesi
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-slate-50/90 p-6 dark:border-zinc-800 dark:bg-[#121216]">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-zinc-100">
              <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <span>Ön İnceleme İçin Kurulum Gerekmez</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
              Görüşme öncesinde kendi kameranızla Canlı Analiz Stüdyosu&apos;nu
              açıp mevcut 6 modülü hemen test edebilirsiniz.
            </p>
            <Link
              href="/analiz"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:underline dark:text-cyan-400"
            >
              <span>Canlı Stüdyoyu Aç</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function DemoPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-sm text-slate-500 dark:text-zinc-400">
          Demo talep formu yükleniyor...
        </div>
      }
    >
      <DemoFormContent />
    </Suspense>
  );
}
