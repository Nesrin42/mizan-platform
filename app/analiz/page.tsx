import { Suspense } from "react";
import { AnalysisStudioClient } from "@/components/AnalysisStudioClient";

export default function AnalizPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500 dark:text-zinc-400">
          Canlı Analiz Stüdyosu hazırlanıyor...
        </div>
      }
    >
      <AnalysisStudioClient />
    </Suspense>
  );
}
