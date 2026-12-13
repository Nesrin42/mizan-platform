from __future__ import annotations

from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class SportSpec:
    key: str
    name_tr: str
    action_noun_tr: str      # basketbolda "şut", teniste "servis", dartta "atış", vs.
    category: str            # "technical" or "strength"
    left_joints: tuple[int, int, int]
    right_joints: tuple[int, int, int]
    triplet_label: str
    min_angle: float
    max_angle: float
    ideal_angle: float
    min_action_duration_ms: float
    max_action_duration_ms: float
    min_motion_range_deg: float
    expected_direction: str  # "up", "down", "hold"
    ideal_curve: list[float] # 40-point normalized ideal angle trajectory (degrees)


def _smooth_curve(points: list[float], n: int = 40) -> list[float]:
    x_old = np.linspace(0.0, 1.0, len(points))
    x_new = np.linspace(0.0, 1.0, n)
    return [round(float(v), 2) for v in np.interp(x_new, x_old, points)]


SPORTS: dict[str, SportSpec] = {
    "basketball": SportSpec(
        key="basketball",
        name_tr="Basketbol Serbest Atış",
        action_noun_tr="şut",
        category="technical",
        left_joints=(11, 13, 15),
        right_joints=(12, 14, 16),
        triplet_label="Omuz – Dirsek – Bilek",
        min_angle=85.0,
        max_angle=105.0,
        ideal_angle=95.0,
        min_action_duration_ms=250.0,
        max_action_duration_ms=2600.0,
        min_motion_range_deg=15.0,
        expected_direction="up",
        # Hazırlık (L-form 95°) -> hafif çökme (88°) -> yükselme ve bırakış (158°) -> takip
        ideal_curve=_smooth_curve([96, 94, 90, 95, 112, 136, 158, 165, 162]),
    ),
    "tennis": SportSpec(
        key="tennis",
        name_tr="Tenis Servisi",
        action_noun_tr="servis",
        category="technical",
        left_joints=(11, 13, 15),
        right_joints=(12, 14, 16),
        triplet_label="Omuz – Dirsek – Bilek",
        min_angle=155.0,
        max_angle=175.0,
        ideal_angle=165.0,
        min_action_duration_ms=250.0,
        max_action_duration_ms=2800.0,
        min_motion_range_deg=20.0,
        expected_direction="up",
        # Trophy pozisyonu (~90°) -> hızlanma -> yüksek temas uzanımı (165°) -> salınım sonu
        ideal_curve=_smooth_curve([98, 90, 96, 122, 148, 165, 168, 150, 132]),
    ),
    "dart": SportSpec(
        key="dart",
        name_tr="Dart Atışı",
        action_noun_tr="atış",
        category="technical",
        left_joints=(11, 13, 15),
        right_joints=(12, 14, 16),
        triplet_label="Omuz – Dirsek – Bilek",
        min_angle=80.0,
        max_angle=100.0,
        ideal_angle=90.0,
        min_action_duration_ms=180.0,
        max_action_duration_ms=2200.0,
        min_motion_range_deg=15.0,
        expected_direction="up",
        # Hedef hizası (92°) -> geri çekiş (68°) -> ivmelenme ve bırakış (146°) -> takip
        ideal_curve=_smooth_curve([92, 82, 70, 90, 118, 145, 152, 150]),
    ),
    "pushup": SportSpec(
        key="pushup",
        name_tr="Şınav",
        action_noun_tr="şınav tekrarı",
        category="strength",
        left_joints=(11, 13, 15),
        right_joints=(12, 14, 16),
        triplet_label="Omuz – Dirsek – Bilek",
        min_angle=75.0,
        max_angle=95.0,
        ideal_angle=85.0,
        min_action_duration_ms=400.0,
        max_action_duration_ms=4500.0,
        min_motion_range_deg=20.0,
        expected_direction="down",
        # Üst başlangıç (168°) -> alt tepe (85°) -> üst bitiş (168°)
        ideal_curve=_smooth_curve([168, 145, 115, 88, 85, 92, 125, 155, 168]),
    ),
    "situp": SportSpec(
        key="situp",
        name_tr="Mekik",
        action_noun_tr="mekik tekrarı",
        category="strength",
        left_joints=(11, 23, 25),
        right_joints=(12, 24, 26),
        triplet_label="Omuz – Kalça – Diz",
        min_angle=35.0,
        max_angle=55.0,
        ideal_angle=45.0,
        min_action_duration_ms=400.0,
        max_action_duration_ms=4500.0,
        min_motion_range_deg=18.0,
        expected_direction="down",
        # Yatış (122°) -> kapanış tepe (45°) -> kontrollü dönüş (122°)
        ideal_curve=_smooth_curve([122, 102, 75, 50, 45, 52, 82, 110, 122]),
    ),
    "plank": SportSpec(
        key="plank",
        name_tr="Plank",
        action_noun_tr="plank duruşu",
        category="strength",
        left_joints=(11, 23, 27),
        right_joints=(12, 24, 28),
        triplet_label="Omuz – Kalça – Ayak Bileği",
        min_angle=170.0,
        max_angle=180.0,
        ideal_angle=176.0,
        min_action_duration_ms=500.0,
        max_action_duration_ms=15000.0,
        min_motion_range_deg=0.0,
        expected_direction="hold",
        # İzometrik düz gövde çizgisi (176° sabit bant)
        ideal_curve=_smooth_curve([176, 176, 175, 176, 177, 176, 176, 176]),
    ),
}


VALID_SPORT_KEYS = tuple(SPORTS.keys())
