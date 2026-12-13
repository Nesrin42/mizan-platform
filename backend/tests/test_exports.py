from __future__ import annotations

from tests.conftest import build_synthetic_frames


def test_pdf_and_csv_export_turkish_support(client):
    reg = client.post(
        "/api/auth/register",
        json={"email": "rapor@mizan.ai", "full_name": "Rapor Test", "password": "Password123"},
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    ath = client.post(
        "/api/athletes",
        json={"name": "Çağrı Şimşek", "branch": "Tenis", "default_sport": "tennis"},
        headers=headers,
    )
    athlete_id = ath.json()["id"]

    frames = build_synthetic_frames("tennis", noise_std=0.004, angle_offset=-12.0, shoulder_sway=0.03)
    rep = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "tennis", "frames": frames},
        headers=headers,
    )
    assert rep.status_code == 201
    report_id = rep.json()["id"]

    # PDF İndirme (FPDF2 Türkçe karakter destekli)
    pdf_res = client.get(f"/api/reports/{report_id}/pdf", headers=headers)
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"].startswith("application/pdf")
    assert pdf_res.content.startswith(b"%PDF-")
    assert len(pdf_res.content) > 2500

    # CSV İndirme (UTF-8 BOM + Türkçe sütunlar)
    csv_res = client.get(f"/api/reports/{report_id}/csv", headers=headers)
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res.headers["content-type"]
    csv_text = csv_res.content.decode("utf-8-sig")
    assert "Çağrı Şimşek" in csv_text
    assert "Tek_Euro_Aci_Derece" in csv_text
    assert "Tenis Servisi" in csv_text
    lines = [ln for ln in csv_text.strip().splitlines() if ln]
    assert len(lines) == len(frames) + 1
