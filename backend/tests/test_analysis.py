from __future__ import annotations

import pytest

from tests.conftest import build_synthetic_frames


def _setup_coach(client):
    reg = client.post(
        "/api/auth/register",
        json={"email": "analiz@mizan.ai", "full_name": "Analiz Test", "password": "Password123"},
    )
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    ath = client.post(
        "/api/athletes",
        json={"name": "Zeynep Kaya", "branch": "Çoklu Branş", "default_sport": "basketball"},
        headers=headers,
    )
    return headers, ath.json()["id"]


@pytest.mark.parametrize(
    "sport,expected_word",
    [
        ("basketball", "şut"),
        ("tennis", "servis"),
        ("dart", "atış"),
        ("pushup", "şınav"),
        ("situp", "mekik"),
        ("plank", "plank"),
    ],
)
def test_all_six_sports_analysis_pipeline(client, sport, expected_word):
    headers, athlete_id = _setup_coach(client)
    frames = build_synthetic_frames(sport, noise_std=0.005)

    res = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": sport, "frames": frames},
        headers=headers,
    )
    assert res.status_code == 201, res.text
    data = res.json()

    assert 0.0 <= data["alignment_score"] <= 100.0
    assert 0.0 <= data["breakdown_risk"] <= 100.0
    assert 0 <= data["smart_score"] <= 1000
    assert data["dtw_distance"] >= 0.0

    # Tek Euro Filtresi ana yöntem olmalı ve gürültüyü azaltmalı
    fc = data["filter_comparison"]
    assert fc["selected_filter"] == "one_euro"
    assert "butterworth" in fc["metrics"]
    assert "moving_average" in fc["metrics"]
    assert fc["metrics"]["one_euro"]["noise_reduction_pct"] >= 0.0

    # SHAP yüzdeleri toplamı 100% (veya sıfır hata ise 0%) olmalı
    shap = data["shap_contributions"]
    assert len(shap) == 6
    total_pct = round(sum(item["percentage"] for item in shap), 1)
    assert total_pct in (0.0, 100.0)

    # Türkçe branş dili kontrolü
    combined_text = (data["coaching_summary"] + " " + " ".join(data["coaching_tips"])).lower()
    assert expected_word in combined_text


def test_faulty_form_increases_risk_and_uses_personal_reference(client):
    headers, athlete_id = _setup_coach(client)

    # 1. İdeal atış -> yüksek Uyum Skoru -> kişisel referans kaydedilir
    good_frames = build_synthetic_frames("basketball", noise_std=0.002)
    r1 = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": good_frames},
        headers=headers,
    )
    assert r1.status_code == 201
    d1 = r1.json()
    assert d1["reference_type"] == "standard"
    assert d1["alignment_score"] >= 78.0

    # 2. İkinci analizde kişisel referans devreye girmeli; omuz kaymalı bozuk form düşük skor ve yüksek risk üretmeli
    bad_frames = build_synthetic_frames(
        "basketball",
        noise_std=0.01,
        angle_offset=-22.0,
        shoulder_sway=0.07,
    )
    r2 = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": bad_frames},
        headers=headers,
    )
    assert r2.status_code == 201
    d2 = r2.json()
    assert d2["reference_type"] == "personal"
    assert d2["alignment_score"] < d1["alignment_score"]
    assert d2["breakdown_risk"] > d1["breakdown_risk"]
