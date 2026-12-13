from __future__ import annotations

import math
from pathlib import Path
import sys

import numpy as np
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker

# backend/ kökünü sys.path'e ekle
BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture()
def db_session(tmp_path: Path):
    db_file = tmp_path / "test_mizan.db"
    engine = create_engine(
        f"sqlite:///{db_file.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        engine.dispose()


@pytest.fixture()
def client(db_session):
    def _override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def _base_landmarks() -> list[dict]:
    """33 adet geçerli MediaPipe Pose iskelet noktası üretir."""
    pts = [{"x": 0.5, "y": 0.5, "z": 0.0, "visibility": 0.95} for _ in range(33)]
    # Temel dik duruş koordinatları
    pts[11] = {"x": 0.45, "y": 0.35, "z": 0.0, "visibility": 0.98}  # Sol omuz
    pts[12] = {"x": 0.52, "y": 0.35, "z": 0.0, "visibility": 0.98}  # Sağ omuz
    pts[13] = {"x": 0.43, "y": 0.46, "z": 0.0, "visibility": 0.95}  # Sol dirsek
    pts[14] = {"x": 0.58, "y": 0.36, "z": 0.0, "visibility": 0.98}  # Sağ dirsek
    pts[15] = {"x": 0.42, "y": 0.56, "z": 0.0, "visibility": 0.95}  # Sol bilek
    pts[16] = {"x": 0.60, "y": 0.28, "z": 0.0, "visibility": 0.98}  # Sağ bilek
    pts[23] = {"x": 0.46, "y": 0.58, "z": 0.0, "visibility": 0.97}  # Sol kalça
    pts[24] = {"x": 0.51, "y": 0.58, "z": 0.0, "visibility": 0.97}  # Sağ kalça
    pts[25] = {"x": 0.46, "y": 0.74, "z": 0.0, "visibility": 0.96}  # Sol diz
    pts[26] = {"x": 0.51, "y": 0.74, "z": 0.0, "visibility": 0.96}  # Sağ diz
    pts[27] = {"x": 0.46, "y": 0.90, "z": 0.0, "visibility": 0.95}  # Sol ayak bileği
    pts[28] = {"x": 0.51, "y": 0.90, "z": 0.0, "visibility": 0.95}  # Sağ ayak bileği
    return pts


def _set_joint_angle_arm(pts: list[dict], angle_deg: float, upper_angle_rad: float = -0.3) -> None:
    """Sağ omuz-dirsek-bilek (12, 14, 16) açısını istenen dereceye yerleştirir."""
    sh = pts[12]
    upper_len = 0.14
    fore_len = 0.13
    ex = sh["x"] + math.cos(upper_angle_rad) * upper_len
    ey = sh["y"] + math.sin(upper_angle_rad) * upper_len
    pts[14]["x"] = ex
    pts[14]["y"] = ey

    # Dirsekten geriye omuza giden vektör açısı: upper_angle_rad + pi
    back_to_shoulder = upper_angle_rad + math.pi
    fore_angle = back_to_shoulder - math.radians(angle_deg)
    pts[16]["x"] = ex + math.cos(fore_angle) * fore_len
    pts[16]["y"] = ey + math.sin(fore_angle) * fore_len


def build_synthetic_frames(
    sport: str,
    n_frames: int = 45,
    fps: float = 30.0,
    noise_std: float = 0.003,
    include_idle: bool = True,
    angle_offset: float = 0.0,
    shoulder_sway: float = 0.0,
) -> list[dict]:
    """
    Seçilen branş için gerçekçi (hazırlık + aksiyon + takip) MediaPipe kare dizisi üretir.
    """
    rng = np.random.default_rng(123)
    dt_ms = 1000.0 / fps
    frames: list[dict] = []

    if sport == "basketball":
        action_angles = np.concatenate([
            np.linspace(95, 90, 8),
            np.linspace(90, 158, 12),
            np.linspace(158, 162, 6),
        ])
    elif sport == "tennis":
        action_angles = np.concatenate([
            np.linspace(98, 92, 6),
            np.linspace(92, 166, 12),
            np.linspace(166, 134, 8),
        ])
    elif sport == "dart":
        action_angles = np.concatenate([
            np.linspace(92, 72, 7),
            np.linspace(72, 148, 11),
            np.linspace(148, 150, 6),
        ])
    elif sport == "pushup":
        action_angles = np.concatenate([
            np.linspace(165, 85, 13),
            np.linspace(85, 165, 13),
        ])
    elif sport == "situp":
        action_angles = np.concatenate([
            np.linspace(120, 45, 13),
            np.linspace(45, 120, 13),
        ])
    else:  # plank
        action_angles = np.full(n_frames, 176.0)

    if include_idle and sport != "plank":
        idle_pre = np.full(10, float(action_angles[0]))
        idle_post = np.full(max(5, n_frames - len(action_angles) - 10), float(action_angles[-1]))
        full_angles = np.concatenate([idle_pre, action_angles, idle_post])
    else:
        full_angles = action_angles

    for idx, deg in enumerate(full_angles):
        pts = _base_landmarks()
        t_deg = float(deg + angle_offset)

        if shoulder_sway > 0:
            pts[12]["x"] += math.sin(idx * 0.45) * shoulder_sway
            pts[11]["x"] += math.sin(idx * 0.45) * shoulder_sway

        if sport == "situp":
            # Sağ omuz-kalça-diz (12, 24, 26)
            hip = pts[24]
            knee = pts[26]
            thigh_ang = math.atan2(knee["y"] - hip["y"], knee["x"] - hip["x"])
            torso_ang = thigh_ang - math.radians(t_deg)
            pts[12]["x"] = hip["x"] + math.cos(torso_ang) * 0.22
            pts[12]["y"] = hip["y"] + math.sin(torso_ang) * 0.22
        elif sport == "plank":
            # Sağ omuz-kalça-ayak bileği (12, 24, 28) yatay çizgi
            pts[28] = {"x": 0.22, "y": 0.72, "z": 0.0, "visibility": 0.96}
            pts[12] = {"x": 0.72, "y": 0.68, "z": 0.0, "visibility": 0.98}
            sag = (180.0 - t_deg) * 0.003
            pts[24] = {"x": 0.47, "y": 0.70 + sag, "z": 0.0, "visibility": 0.97}
        else:
            upper_rad = -1.7 if sport == "tennis" else -0.25
            _set_joint_angle_arm(pts, t_deg, upper_angle_rad=upper_rad)

        # Gerçekçi kamera titremesi ekle
        if noise_std > 0:
            for p in pts:
                p["x"] = float(np.clip(p["x"] + rng.normal(0.0, noise_std), 0.01, 0.99))
                p["y"] = float(np.clip(p["y"] + rng.normal(0.0, noise_std), 0.01, 0.99))

        frames.append({
            "timestamp_ms": round(idx * dt_ms, 2),
            "landmarks": pts,
        })

    return frames
