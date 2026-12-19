import { NextResponse } from "next/server";
import { rateLimitErrorResponse } from "@/lib/server/http";
import {
  MAX_TTS_TEXT_LENGTH,
  synthesizeTurkishSpeech,
} from "@/lib/server/neuralTts";
import { checkApiRateLimit } from "@/lib/server/rateLimit";

export async function POST(request: Request) {
  const rl = await checkApiRateLimit(request, "tts_speech", {
    limit: 60,
    windowMs: 60 * 1000,
  });

  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla seslendirme isteği gönderildi.",
      rl
    );
  }

  let body: { text?: unknown; voice?: unknown; rate?: unknown } = {};
  try {
    body = (await request.json()) as {
      text?: unknown;
      voice?: unknown;
      rate?: unknown;
    };
  } catch {
    return NextResponse.json(
      { error: "Geçersiz JSON istek gövdesi." },
      { status: 400 }
    );
  }

  const rawText = typeof body.text === "string" ? body.text.trim() : "";
  if (!rawText) {
    return NextResponse.json(
      { error: "Seslendirilecek metin (text) zorunludur." },
      { status: 400 }
    );
  }

  if (rawText.length > MAX_TTS_TEXT_LENGTH) {
    return NextResponse.json(
      {
        error: `Metin en fazla ${MAX_TTS_TEXT_LENGTH} karakter olabilir.`,
      },
      { status: 400 }
    );
  }

  const voice = typeof body.voice === "string" ? body.voice.trim() : undefined;
  const rate =
    typeof body.rate === "number" && Number.isFinite(body.rate)
      ? body.rate
      : undefined;

  try {
    const result = await synthesizeTurkishSpeech({
      text: rawText,
      voice,
      rate,
    });

    return new NextResponse(new Uint8Array(result.audio), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "X-TTS-Cache": result.cacheStatus,
        "X-TTS-Voice": result.voice,
      },
    });
  } catch (err) {
    console.warn(
      "[TTS] Nöral Türkçe seslendirme geçici olarak kullanılamıyor:",
      err instanceof Error ? err.message : "Bilinmeyen hata"
    );
    return NextResponse.json(
      {
        error: "Nöral seslendirme servisine ulaşılamadı.",
        fallback: "speechSynthesis",
      },
      { status: 503 }
    );
  }
}
