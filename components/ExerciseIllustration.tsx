"use client";

import type { ExerciseId } from "@/lib/types";

interface ExerciseIllustrationProps {
  exerciseId: ExerciseId;
  className?: string;
}

/**
 * Her branş ve hareket için eklem eksenlerini gösteren sade, mühendislik odaklı SVG diyagram.
 */
export function ExerciseIllustration({
  exerciseId,
  className = "w-full h-36",
}: ExerciseIllustrationProps) {
  return (
    <svg
      viewBox="0 0 220 120"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Arka plan koordinat çizgisi */}
      <line
        x1="16"
        y1="98"
        x2="204"
        y2="98"
        className="stroke-slate-300 dark:stroke-zinc-700"
        strokeWidth="1.5"
        strokeDasharray="4 4"
      />

      {exerciseId === "pushup" && (
        <g>
          {/* Gövde ve kollar */}
          <path
            d="M42 94 L105 70 L156 50"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M156 50 L144 74 L158 94"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="172" cy="43" r="7" className="stroke-blue-700 dark:stroke-cyan-400" strokeWidth="2.5" />
          <circle cx="156" cy="50" r="3.5" className="fill-orange-500 dark:fill-cyan-300" />
          <circle cx="144" cy="74" r="4" className="fill-orange-500 dark:fill-amber-400" />
          <circle cx="105" cy="70" r="3.5" className="fill-blue-700 dark:fill-cyan-400" />
          {/* Açı yayı */}
          <path
            d="M150 64 A12 12 0 0 1 153 84"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="1.5"
          />
          <text x="115" y="42" className="fill-slate-600 dark:fill-zinc-300 text-[10px] font-mono font-semibold">
            75°–105°
          </text>
        </g>
      )}

      {exerciseId === "situp" && (
        <g>
          <path
            d="M66 56 L104 92 L144 64 L172 94"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M72 60 L92 50"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="57" cy="45" r="7" className="stroke-blue-700 dark:stroke-cyan-400" strokeWidth="2.5" />
          <circle cx="104" cy="92" r="4" className="fill-orange-500 dark:fill-amber-400" />
          <circle cx="144" cy="64" r="3.5" className="fill-blue-700 dark:fill-cyan-400" />
          <text x="88" y="34" className="fill-slate-600 dark:fill-zinc-300 text-[10px] font-mono font-semibold">
            35°–60°
          </text>
        </g>
      )}

      {exerciseId === "plank" && (
        <g>
          <path
            d="M42 74 L106 64 L162 55"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M162 55 L162 94 L182 94"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="178" cy="49" r="7" className="stroke-blue-700 dark:stroke-cyan-400" strokeWidth="2.5" />
          <circle cx="162" cy="55" r="3.5" className="fill-orange-500 dark:fill-amber-400" />
          <circle cx="106" cy="64" r="4" className="fill-blue-700 dark:fill-cyan-400" />
          <text x="90" y="42" className="fill-slate-600 dark:fill-zinc-300 text-[10px] font-mono font-semibold">
            168°–180°
          </text>
        </g>
      )}

      {exerciseId === "basketball_ft" && (
        <g>
          <path
            d="M95 96 L104 72 L96 52 L98 28"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M98 30 L122 28 L128 14"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="98" cy="18" r="6.5" className="stroke-blue-700 dark:stroke-cyan-400" strokeWidth="2.5" />
          <circle cx="136" cy="14" r="5" className="fill-orange-500 dark:fill-amber-400" />
          <circle cx="122" cy="28" r="3.5" className="fill-orange-500 dark:fill-amber-400" />
          <circle cx="104" cy="72" r="3.5" className="fill-blue-700 dark:fill-cyan-400" />
          <text x="132" y="46" className="fill-slate-600 dark:fill-zinc-300 text-[10px] font-mono font-semibold">
            85°–105°
          </text>
        </g>
      )}

      {exerciseId === "tennis_serve" && (
        <g>
          <path
            d="M92 96 L102 72 L96 52 L106 28"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M106 28 L124 14 L138 6"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <ellipse
            cx="144"
            cy="10"
            rx="7"
            ry="4"
            transform="rotate(-35 144 10)"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="2"
          />
          <circle cx="102" cy="17" r="6.5" className="stroke-blue-700 dark:stroke-cyan-400" strokeWidth="2.5" />
          <circle cx="106" cy="28" r="3.5" className="fill-orange-500 dark:fill-amber-400" />
          <text x="128" y="42" className="fill-slate-600 dark:fill-zinc-300 text-[10px] font-mono font-semibold">
            155°–180°
          </text>
        </g>
      )}

      {exerciseId === "dart_throw" && (
        <g>
          <path
            d="M92 96 L94 60 L96 34"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <path
            d="M96 34 L126 34 L142 20"
            className="stroke-orange-500 dark:stroke-amber-400"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="145"
            y1="19"
            x2="164"
            y2="19"
            className="stroke-blue-700 dark:stroke-cyan-400"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="94" cy="21" r="6.5" className="stroke-blue-700 dark:stroke-cyan-400" strokeWidth="2.5" />
          <circle cx="126" cy="34" r="4" className="fill-orange-500 dark:fill-amber-400" />
          <text x="122" y="54" className="fill-slate-600 dark:fill-zinc-300 text-[10px] font-mono font-semibold">
            85°–105°
          </text>
        </g>
      )}
    </svg>
  );
}
