from __future__ import annotations

import csv
import io
from pathlib import Path

from fpdf import FPDF
from fpdf.enums import XPos, YPos

from app.models import AnalysisReport, Athlete
from app.sports_config import SPORTS


FONT_CANDIDATES = [
    (Path(r"C:\Windows\Fonts\arial.ttf"), Path(r"C:\Windows\Fonts\arialbd.ttf")),
    (Path(r"C:\Windows\Fonts\segoeui.ttf"), Path(r"C:\Windows\Fonts\segoeuib.ttf")),
    (Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),
    (Path("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf"), Path("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf")),
]


def _resolve_unicode_fonts() -> tuple[str, str] | None:
    for reg, bold in FONT_CANDIDATES:
        if reg.exists():
            return str(reg), str(bold if bold.exists() else reg)
    return None


class MizanPDF(FPDF):
    def __init__(self, font_family: str) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.mizan_font = font_family
        self.set_auto_page_break(auto=True, margin=15)

    def footer(self) -> None:
        self.set_y(-12)
        self.set_font(self.mizan_font, "", 8)
        self.set_text_color(107, 114, 128)
        self.cell(
            0,
            8,
            f"MİZAN Biyomekanik Analiz Platformu · Sayfa {self.page_no()}/{{nb}}",
            align="C",
        )


def generate_report_pdf(report: AnalysisReport, athlete: Athlete) -> bytes:
    """
    FPDF2 ile tam Türkçe karakter destekli, grafikli ve SHAP açıklamalı PDF raporu üretir.
    """
    font_pair = _resolve_unicode_fonts()
    font_family = "MizanSans" if font_pair else "Helvetica"

    pdf = MizanPDF(font_family=font_family)
    pdf.alias_nb_pages()

    if font_pair:
        reg_path, bold_path = font_pair
        pdf.add_font("MizanSans", "", reg_path)
        pdf.add_font("MizanSans", "B", bold_path)

    pdf.add_page()

    spec = SPORTS.get(report.sport)
    sport_name = spec.name_tr if spec else report.sport
    ref_label = "Kişisel İmza Referansı" if report.reference_type == "personal" else "Standart Branş Referansı"
    date_str = report.created_at.strftime("%d.%m.%Y %H:%M")

    # Üst Başlık Bandı
    pdf.set_fill_color(10, 13, 18)
    pdf.rect(0, 0, 210, 32, style="F")
    pdf.set_fill_color(5, 150, 105)
    pdf.rect(0, 32, 210, 1.5, style="F")

    pdf.set_xy(14, 7)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font(font_family, "B", 16)
    pdf.cell(120, 8, "MİZAN — Biyomekanik Performans Raporu", new_x=XPos.RIGHT, new_y=YPos.TOP)

    pdf.set_xy(135, 8)
    pdf.set_font(font_family, "", 9)
    pdf.set_text_color(167, 243, 208)
    pdf.cell(61, 6, f"Rapor #{report.id} · {date_str}", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_xy(14, 17)
    pdf.set_text_color(209, 213, 219)
    pdf.set_font(font_family, "", 10)
    pdf.cell(
        182,
        6,
        f"Sporcu: {athlete.name}  |  Branş: {sport_name}  |  Referans: {ref_label}",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )

    # KPI Kartları (4 kutu)
    y_kpi = 40
    box_w = 43.5
    gap = 2.6
    kpis = [
        ("UYUM SKORU", f"{report.alignment_score:.1f} / 100", (5, 150, 105)),
        ("ÇÖZÜLME RİSKİ", f"%{report.breakdown_risk:.1f}", (220, 38, 38) if report.breakdown_risk >= 45 else (217, 119, 6)),
        ("MİZAN PUANI", f"{report.smart_score} / 1000", (29, 78, 216)),
        ("DTW MESAFESİ", f"{report.dtw_distance:.1f}°", (17, 24, 39)),
    ]
    for idx, (label, val, color) in enumerate(kpis):
        x = 14 + idx * (box_w + gap)
        pdf.set_fill_color(248, 250, 252)
        pdf.set_draw_color(228, 228, 231)
        pdf.rect(x, y_kpi, box_w, 20, style="DF")
        pdf.set_xy(x + 3, y_kpi + 3)
        pdf.set_font(font_family, "B", 7.5)
        pdf.set_text_color(107, 114, 128)
        pdf.cell(box_w - 6, 4, label, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_xy(x + 3, y_kpi + 9)
        pdf.set_font(font_family, "B", 13)
        pdf.set_text_color(*color)
        pdf.cell(box_w - 6, 8, val, new_x=XPos.RIGHT, new_y=YPos.TOP)

    # Koçluk Özeti Kutusu
    y_sum = 65
    pdf.set_fill_color(236, 253, 245)
    pdf.set_draw_color(167, 243, 208)
    pdf.rect(14, y_sum, 182, 20, style="DF")
    pdf.set_xy(18, y_sum + 2.5)
    pdf.set_font(font_family, "B", 9)
    pdf.set_text_color(4, 120, 87)
    pdf.cell(174, 5, "YAPAY ZEKÂ KOÇLUK DEĞERLENDİRMESİ", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_x(18)
    pdf.set_font(font_family, "", 9.5)
    pdf.set_text_color(10, 13, 18)
    pdf.multi_cell(174, 4.8, report.coaching_summary)

    # Referans vs Ölçülen Eğri Grafiği (Vektörel Çizim)
    y_chart = 91
    chart_x, chart_y, chart_w, chart_h = 14, y_chart + 7, 182, 46
    pdf.set_xy(14, y_chart)
    pdf.set_font(font_family, "B", 10)
    pdf.set_text_color(10, 13, 18)
    pdf.cell(120, 6, "Referans Koridoru ve Ölçülen Hareket Eğrisi (DTW Hizalı)", new_x=XPos.RIGHT, new_y=YPos.TOP)
    pdf.set_font(font_family, "", 8)
    pdf.set_text_color(5, 150, 105)
    pdf.cell(62, 6, "Yeşil: İdeal Referans  |  Kırmızı: Sporcu", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_fill_color(250, 250, 249)
    pdf.set_draw_color(212, 212, 216)
    pdf.rect(chart_x, chart_y, chart_w, chart_h, style="DF")

    measured = report.series_data.get("measured_aligned", [])
    ref_curve = report.series_data.get("reference_curve", [])
    c_low = report.series_data.get("corridor_low", [])
    c_high = report.series_data.get("corridor_high", [])

    if measured and ref_curve:
        all_vals = measured + ref_curve + c_low + c_high
        y_min = max(0.0, min(all_vals) - 8.0)
        y_max = min(185.0, max(all_vals) + 8.0)
        span = max(y_max - y_min, 10.0)

        def _pt(idx: int, total: int, val: float) -> tuple[float, float]:
            px = chart_x + 4 + (idx / max(total - 1, 1)) * (chart_w - 8)
            py = chart_y + chart_h - 4 - ((val - y_min) / span) * (chart_h - 8)
            return px, py

        # Yatay kılavuz çizgileri
        pdf.set_draw_color(226, 232, 240)
        pdf.set_line_width(0.2)
        for step in range(1, 4):
            gy = chart_y + (chart_h * step / 4.0)
            pdf.line(chart_x, gy, chart_x + chart_w, gy)

        # Yeşil koridor sınırları (kesikli/yumuşak çizgi)
        if len(c_low) == len(ref_curve) and len(c_high) == len(ref_curve):
            pdf.set_draw_color(167, 243, 208)
            pdf.set_line_width(0.4)
            for idx in range(len(ref_curve) - 1):
                x1, y1 = _pt(idx, len(ref_curve), c_high[idx])
                x2, y2 = _pt(idx + 1, len(ref_curve), c_high[idx + 1])
                pdf.line(x1, y1, x2, y2)
                x1l, y1l = _pt(idx, len(ref_curve), c_low[idx])
                x2l, y2l = _pt(idx + 1, len(ref_curve), c_low[idx + 1])
                pdf.line(x1l, y1l, x2l, y2l)

        # İdeal Referans Eğrisi (Yeşil)
        pdf.set_draw_color(5, 150, 105)
        pdf.set_line_width(0.8)
        for idx in range(len(ref_curve) - 1):
            x1, y1 = _pt(idx, len(ref_curve), ref_curve[idx])
            x2, y2 = _pt(idx + 1, len(ref_curve), ref_curve[idx + 1])
            pdf.line(x1, y1, x2, y2)

        # Ölçülen Sporcu Eğrisi (Kırmızı)
        pdf.set_draw_color(220, 38, 38)
        pdf.set_line_width(0.85)
        for idx in range(len(measured) - 1):
            x1, y1 = _pt(idx, len(measured), measured[idx])
            x2, y2 = _pt(idx + 1, len(measured), measured[idx + 1])
            pdf.line(x1, y1, x2, y2)

    pdf.set_line_width(0.2)

    # SHAP Hata Katkı Analizi
    y_shap = chart_y + chart_h + 7
    pdf.set_xy(14, y_shap)
    pdf.set_font(font_family, "B", 10)
    pdf.set_text_color(10, 13, 18)
    pdf.cell(182, 6, "SHAP Açıklanabilirlik Analizi — Puan Düşüşünün Yüzdelik Sebepleri", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    y_bar = y_shap + 7
    for item in report.shap_contributions[:5]:
        pct = float(item.get("percentage", 0.0))
        label_tr = str(item.get("label_tr", item.get("feature", "")))
        obs = item.get("observed_value", 0.0)

        pdf.set_xy(14, y_bar)
        pdf.set_font(font_family, "", 8.8)
        pdf.set_text_color(55, 65, 81)
        pdf.cell(66, 6, label_tr, new_x=XPos.RIGHT, new_y=YPos.TOP)

        # Bar arka planı
        bar_x, bar_w = 82, 82
        pdf.set_fill_color(229, 231, 235)
        pdf.rect(bar_x, y_bar + 1.4, bar_w, 3.2, style="F")
        fill_w = max(0.0, min(bar_w, (pct / 100.0) * bar_w))
        if fill_w > 0:
            pdf.set_fill_color(29, 78, 216) if pct < 40 else pdf.set_fill_color(220, 38, 38)
            pdf.rect(bar_x, y_bar + 1.4, fill_w, 3.2, style="F")

        pdf.set_xy(167, y_bar)
        pdf.set_font(font_family, "B", 8.8)
        pdf.set_text_color(10, 13, 18)
        pdf.cell(29, 6, f"%{pct:.1f} (sapma: {obs:.1f})", align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        y_bar += 6.5

    # Filtre Karşılaştırması ve Pencere Özeti
    y_filt = y_bar + 4
    pdf.set_xy(14, y_filt)
    pdf.set_font(font_family, "B", 10)
    pdf.set_text_color(10, 13, 18)
    pdf.cell(182, 6, "Sinyal Yumuşatma Filtre Karşılaştırması & Atış Penceresi", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    metrics = report.filter_comparison.get("metrics", {})
    win = report.release_window
    pdf.set_font(font_family, "", 8.5)
    pdf.set_text_color(75, 85, 99)
    pdf.set_x(14)
    pdf.cell(
        182,
        5,
        f"Otomatik Atış Penceresi: Kare {win.get('start_frame', 0)}–{win.get('end_frame', 0)} "
        f"(Tepe: Kare {win.get('peak_frame', 0)}, Süre: {win.get('duration_ms', 0)} ms, "
        f"Ayıklanan Boş Kare: {win.get('trimmed_frames', 0)})",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )

    filter_names = {
        "one_euro": "Tek Euro Filtresi (Seçilen Ana Yöntem)",
        "butterworth": "Butterworth Filtresi",
        "moving_average": "Hareketli Ortalama",
    }
    for f_key, f_label in filter_names.items():
        fm = metrics.get(f_key, {})
        pdf.set_x(14)
        pdf.cell(
            182,
            5,
            f"• {f_label}: Titreme Azaltma %{fm.get('noise_reduction_pct', 0)} | "
            f"Gecikme: {fm.get('lag_frames', 0)} kare | RMSE: {fm.get('rmse_vs_raw', 0)}°",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

    # Koçluk Önerileri
    y_tips = pdf.get_y() + 4
    pdf.set_xy(14, y_tips)
    pdf.set_font(font_family, "B", 10)
    pdf.set_text_color(4, 120, 87)
    pdf.cell(182, 6, "Bir Sonraki Antrenman İçin Koçluk Önerileri", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_font(font_family, "", 9)
    pdf.set_text_color(17, 24, 39)
    for idx, tip in enumerate(report.coaching_tips, start=1):
        pdf.set_x(14)
        pdf.multi_cell(182, 5, f"{idx}. {tip}")

    raw_out = pdf.output()
    return bytes(raw_out)


def generate_report_csv(report: AnalysisReport, athlete: Athlete) -> str:
    """
    Excel ile tam uyumlu UTF-8 BOM'lu ham ve filtrelenmiş kinematik veri CSV çıktısı üretir.
    """
    output = io.StringIO()
    writer = csv.writer(output)

    spec = SPORTS.get(report.sport)
    sport_name = spec.name_tr if spec else report.sport

    writer.writerow([
        "Rapor_ID",
        "Sporcu",
        "Brans",
        "Referans_Tipi",
        "Uyum_Skoru",
        "Cozulme_Riski_Yuzde",
        "MIZAN_Puani",
        "Kare_No",
        "Zaman_ms",
        "Ham_Aci_Derece",
        "Tek_Euro_Aci_Derece",
        "Butterworth_Aci_Derece",
        "Hareketli_Ortalama_Aci_Derece",
        "Atis_Penceresi_Icinde",
    ])

    ts = report.series_data.get("timestamps_ms", [])
    raw = report.series_data.get("raw_angles", [])
    oe = report.series_data.get("one_euro_angles", [])
    bw = report.series_data.get("butterworth_angles", [])
    ma = report.series_data.get("moving_avg_angles", [])

    s_f = int(report.release_window.get("start_frame", 0))
    e_f = int(report.release_window.get("end_frame", len(ts) - 1))

    for i in range(len(ts)):
        in_win = "Evet" if s_f <= i <= e_f else "Hayir"
        writer.writerow([
            report.id,
            athlete.name,
            sport_name,
            report.reference_type,
            report.alignment_score,
            report.breakdown_risk,
            report.smart_score,
            i,
            ts[i],
            raw[i] if i < len(raw) else "",
            oe[i] if i < len(oe) else "",
            bw[i] if i < len(bw) else "",
            ma[i] if i < len(ma) else "",
            in_win,
        ])

    return "\ufeff" + output.getvalue()
