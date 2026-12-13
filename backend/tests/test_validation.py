from __future__ import annotations

from tests.conftest import build_synthetic_frames


def _setup_coach_and_athlete(client):
    reg = client.post(
        "/api/auth/register",
        json={"email": "val@mizan.ai", "full_name": "Doğrulama Test", "password": "Password123"},
    )
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    ath = client.post(
        "/api/athletes",
        json={"name": "Deneme Sporcu", "branch": "Basketbol", "default_sport": "basketball"},
        headers=headers,
    )
    return headers, ath.json()["id"]


def test_reject_empty_and_too_short_frames(client):
    headers, athlete_id = _setup_coach_and_athlete(client)

    empty_res = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": []},
        headers=headers,
    )
    assert empty_res.status_code == 422

    short_frames = build_synthetic_frames("basketball")[:8]
    short_res = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": short_frames},
        headers=headers,
    )
    assert short_res.status_code == 422


def test_reject_low_visibility_no_person_video(client):
    headers, athlete_id = _setup_coach_and_athlete(client)
    frames = build_synthetic_frames("basketball")
    for f in frames:
        for p in f["landmarks"]:
            p["visibility"] = 0.05

    res = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": frames},
        headers=headers,
    )
    assert res.status_code == 422


def test_reject_static_frozen_frames_no_movement(client):
    headers, athlete_id = _setup_coach_and_athlete(client)
    base = build_synthetic_frames("basketball", noise_std=0.0)[0]
    frozen_frames = [
        {"timestamp_ms": float(i * 33.3), "landmarks": base["landmarks"]}
        for i in range(30)
    ]

    res = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": frozen_frames},
        headers=headers,
    )
    assert res.status_code == 422


def test_reject_corrupted_non_increasing_timestamps_and_nan(client):
    headers, athlete_id = _setup_coach_and_athlete(client)
    frames = build_synthetic_frames("dart")
    frames[5]["timestamp_ms"] = frames[4]["timestamp_ms"]  # Artmayan zaman damgası

    bad_ts = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "dart", "frames": frames},
        headers=headers,
    )
    assert bad_ts.status_code == 422

    # Eksik eklem sayısı
    frames2 = build_synthetic_frames("dart")
    frames2[0]["landmarks"] = frames2[0]["landmarks"][:10]
    bad_lm = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "dart", "frames": frames2},
        headers=headers,
    )
    assert bad_lm.status_code == 422
