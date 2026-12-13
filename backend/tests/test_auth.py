from __future__ import annotations

from sqlalchemy import select

from app.models import User
from tests.conftest import build_synthetic_frames


def _register_and_login(client, email: str, password: str = "GuvenliSifre123!", full_name: str = "Antrenör Test"):
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "full_name": full_name,
            "password": password,
            "interests": ["basketball", "tennis", "dart"],
        },
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return data["access_token"], data["user"]


def test_register_bcrypt_and_login_flow(client, db_session):
    token, user_data = _register_and_login(client, "koc1@mizan.ai", "Mizan2026!")
    assert user_data["email"] == "koc1@mizan.ai"
    assert len(token) > 20

    # Veritabanında şifrenin düz metin değil bcrypt hash'i olarak saklandığını doğrula
    user_row = db_session.scalar(select(User).where(User.email == "koc1@mizan.ai"))
    assert user_row is not None
    assert user_row.hashed_password != "Mizan2026!"
    assert user_row.hashed_password.startswith("$2")

    # Yanlış şifre reddedilmeli
    bad_login = client.post("/api/auth/login", json={"email": "koc1@mizan.ai", "password": "wrong"})
    assert bad_login.status_code == 401

    # Doğru şifre ile giriş ve /me kontrolü
    good_login = client.post("/api/auth/login", json={"email": "koc1@mizan.ai", "password": "Mizan2026!"})
    assert good_login.status_code == 200
    jwt_token = good_login.json()["access_token"]

    me_res = client.get("/api/auth/me", headers={"Authorization": f"Bearer {jwt_token}"})
    assert me_res.status_code == 200
    assert me_res.json()["email"] == "koc1@mizan.ai"


def test_interests_require_at_least_one_selection(client):
    token, _ = _register_and_login(client, "ilgi@mizan.ai")
    headers = {"Authorization": f"Bearer {token}"}

    bad = client.put("/api/auth/interests", json={"interests": []}, headers=headers)
    assert bad.status_code == 422

    ok = client.put("/api/auth/interests", json={"interests": ["basketball", "pushup"]}, headers=headers)
    assert ok.status_code == 200
    assert ok.json()["interests"] == ["basketball", "pushup"]


def test_ownership_isolation_between_coaches(client):
    token_a, _ = _register_and_login(client, "koc_a@mizan.ai", full_name="Antrenör A")
    token_b, _ = _register_and_login(client, "koc_b@mizan.ai", full_name="Antrenör B")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # Antrenör A sporcu oluşturup analiz yaptırıyor
    ath_res = client.post(
        "/api/athletes",
        json={"name": "Efe Yılmaz", "branch": "Basketbol", "default_sport": "basketball"},
        headers=headers_a,
    )
    assert ath_res.status_code == 201
    athlete_id = ath_res.json()["id"]

    frames = build_synthetic_frames("basketball")
    rep_res = client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": frames},
        headers=headers_a,
    )
    assert rep_res.status_code == 201
    report_id = rep_res.json()["id"]

    # Antrenör B, Antrenör A'nın sporcusuna, raporuna ve PDF/CSV çıktısına erişememeli
    assert client.get(f"/api/athletes/{athlete_id}", headers=headers_b).status_code == 403
    assert client.delete(f"/api/athletes/{athlete_id}", headers=headers_b).status_code == 403
    assert client.post(
        "/api/analyze",
        json={"athlete_id": athlete_id, "sport": "basketball", "frames": frames},
        headers=headers_b,
    ).status_code == 403
    assert client.get(f"/api/reports/{report_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/reports/{report_id}/pdf", headers=headers_b).status_code == 403
    assert client.get(f"/api/reports/{report_id}/csv", headers=headers_b).status_code == 403

    # Yetkisiz (token olmadan) erişim 401 dönmeli
    assert client.get("/api/athletes").status_code == 401
