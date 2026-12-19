import { NextResponse } from "next/server";
import { jsonError, rateLimitErrorResponse } from "@/lib/server/http";
import { checkApiRateLimit } from "@/lib/server/rateLimit";

const ALLOWED_VOICES = new Set([
  "alloy",
  "ash",
  "ballad",
  "coral",
  "echo",
  "fable",
  "nova",
  "onyx",
  "sage",
  "shimmer",
]);

const MAX_TTS_TEXT_LENGTH = 400;

export async function POST(req: Request) {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return jsonError(
      "Nöral TTS servisi yapılandırılmadı; tarayıcı ses sentezi kullanılacak.",
      503
    );
  }

  const rl = await checkApiRateLimit(req, "tts_speech", {
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      "Çok fazla ses sentezi isteği gönderildi. Lütfen kısa süre bekleyin.",
      rl
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Geçersiz JSON gövdesi.", 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonError("Geçersiz istek gövdesi.", 400);
  }

  const obj = body as Record<string, unknown>;
  if (typeof obj.text !== "string") {
    return jsonError("text alanı zorunlu bir metin olmalıdır.", 400);
  }

  const text = obj.text.trim();
  if (!text) {
    return jsonError("text alanı boş olamaz.", 400);
  }
  if (text.length > MAX_TTS_TEXT_LENGTH) {
    return jsonError(
      `text alanı en fazla ${MAX_TTS_TEXT_LENGTH} karakter olabilir.`,
      400
    );
  }

  const requestedVoice =
    typeof obj.voice === "string" ? obj.voice.trim().toLowerCase() : "alloy";
  const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : "alloy";

  try {
    const upstream = await fetch("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini-tts",
        input: text,
        voice,
        response_format: "mp3",
      }),
      signal: AbortSignal.timeout(12_000),
    });

    if (!upstream.ok) {
      return jsonError(
        "Nöral TTS servisi yanıt üretemedi; tarayıcı ses sentezine geri dönülebilir.",
        502
      );
    }

    const audioBuffer = await upstream.arrayBuffer();
    return new NextResponse(audioBuffer, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return jsonError(
      "Nöral TTS servisine ulaşılamadı; tarayıcı ses sentezine geri dönülebilir.",
      502
    );
  }
}
