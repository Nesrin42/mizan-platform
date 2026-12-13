from __future__ import annotations

import math
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.sports_config import SPORTS, VALID_SPORT_KEYS


SportKey = Literal["basketball", "tennis", "dart", "pushup", "situp", "plank"]


class UserRegister(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=6, max_length=128)
    role: Literal["coach", "athlete"] = "coach"
    interests: list[SportKey] = Field(
        default_factory=lambda: ["basketball", "tennis", "dart", "pushup", "situp", "plank"],
        min_length=1,
    )

    @field_validator("full_name")
    @classmethod
    def strip_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Ad soyad en az 2 karakter olmalıdır.")
        return cleaned

    @field_validator("interests")
    @classmethod
    def unique_interests(cls, v: list[SportKey]) -> list[SportKey]:
        deduped = list(dict.fromkeys(v))
        if not deduped:
            raise ValueError("En az bir ilgi alanı seçili kalmalıdır.")
        return deduped


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class UserInterestsUpdate(BaseModel):
    interests: list[SportKey] = Field(min_length=1)

    @field_validator("interests")
    @classmethod
    def validate_non_empty(cls, v: list[SportKey]) -> list[SportKey]:
        deduped = list(dict.fromkeys(v))
        if not deduped:
            raise ValueError("En az bir branş veya egzersiz seçili kalmalıdır.")
        return deduped


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    full_name: str
    role: str
    interests: list[str]
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AthleteCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    branch: str = Field(min_length=2, max_length=80)
    default_sport: SportKey = "basketball"
    meta: str = Field(default="", max_length=255)
    target_accuracy: float = Field(default=90.0, ge=50.0, le=100.0)

    @field_validator("name", "branch", "meta")
    @classmethod
    def clean_text(cls, v: str) -> str:
        return v.strip()


class AthleteUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    branch: str | None = Field(default=None, min_length=2, max_length=80)
    default_sport: SportKey | None = None
    meta: str | None = Field(default=None, max_length=255)
    target_accuracy: float | None = Field(default=None, ge=50.0, le=100.0)


class AthleteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    name: str
    branch: str
    default_sport: str
    meta: str
    target_accuracy: float
    personal_references: dict
    created_at: datetime


class LandmarkPoint(BaseModel):
    x: float
    y: float
    z: float = 0.0
    visibility: float = 1.0

    @field_validator("x", "y", "z", "visibility")
    @classmethod
    def must_be_finite(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("Eklem koordinatları geçersiz (NaN/Sonsuz değer içeriyor).")
        return float(v)

    @field_validator("x", "y")
    @classmethod
    def reasonable_coord_range(cls, v: float) -> float:
        if v < -2.0 or v > 3.0:
            raise ValueError("Eklem koordinatı geçerli kadraj sınırlarının dışında.")
        return v

    @field_validator("visibility")
    @classmethod
    def visibility_range(cls, v: float) -> float:
        if v < 0.0 or v > 1.0:
            raise ValueError("Görünürlük skoru 0.0 ile 1.0 arasında olmalıdır.")
        return v


class PoseFrame(BaseModel):
    timestamp_ms: float = Field(ge=0.0)
    landmarks: list[LandmarkPoint]

    @field_validator("timestamp_ms")
    @classmethod
    def valid_ts(cls, v: float) -> float:
        if not math.isfinite(v):
            raise ValueError("Zaman damgası geçersiz.")
        return float(v)

    @field_validator("landmarks")
    @classmethod
    def enough_landmarks(cls, v: list[LandmarkPoint]) -> list[LandmarkPoint]:
        if len(v) < 29:
            raise ValueError(
                "Eksik iskelet noktası: MediaPipe Pose formatında en az 29 eklem noktası (0-28) gereklidir."
            )
        return v


class AnalysisRequest(BaseModel):
    athlete_id: int = Field(gt=0)
    sport: SportKey
    side: Literal["auto", "left", "right"] = "auto"
    use_personal_reference: bool = True
    frames: list[PoseFrame]

    @model_validator(mode="after")
    def validate_video_integrity(self) -> "AnalysisRequest":
        if len(self.frames) < 15:
            raise ValueError(
                "Hatalı veya çok kısa veri: En az 15 kare gereklidir; sahte rapor üretilmedi."
            )

        timestamps = [f.timestamp_ms for f in self.frames]
        for idx in range(1, len(timestamps)):
            if timestamps[idx] <= timestamps[idx - 1]:
                raise ValueError(
                    "Bozuk zaman akışı: Kare zaman damgaları kesinlikle artan sırada olmalıdır."
                )

        duration_ms = timestamps[-1] - timestamps[0]
        if duration_ms < 400.0:
            raise ValueError(
                "Video süresi çok kısa (en az 400 ms gereklidir); sahte rapor üretilmedi."
            )

        spec = SPORTS[self.sport]
        left_idx = spec.left_joints
        right_idx = spec.right_joints

        def _chain_vis_ratio(joint_indices: tuple[int, int, int]) -> float:
            valid_frames = 0
            for frame in self.frames:
                if all(frame.landmarks[j].visibility >= 0.40 for j in joint_indices):
                    valid_frames += 1
            return valid_frames / len(self.frames)

        if self.side == "left":
            vis_ratio = _chain_vis_ratio(left_idx)
        elif self.side == "right":
            vis_ratio = _chain_vis_ratio(right_idx)
        else:
            vis_ratio = max(_chain_vis_ratio(left_idx), _chain_vis_ratio(right_idx))

        if vis_ratio < 0.60:
            raise ValueError(
                "İskelet eklem noktaları yeterince görünür değil (boş veya kişisiz video). Sahte rapor üretilmedi."
            )

        # Hareket varlığı kontrolü (donuk / statik / kopyalanmış kare koruması)
        chosen = left_idx if (self.side == "left" or _chain_vis_ratio(left_idx) >= _chain_vis_ratio(right_idx)) else right_idx
        xs = [f.landmarks[chosen[2]].x for f in self.frames]
        ys = [f.landmarks[chosen[2]].y for f in self.frames]
        coord_span = max(max(xs) - min(xs), max(ys) - min(ys))

        # Açısal aralık hesabı
        angles: list[float] = []
        for f in self.frames:
            a, b, c = f.landmarks[chosen[0]], f.landmarks[chosen[1]], f.landmarks[chosen[2]]
            v1x, v1y = a.x - b.x, a.y - b.y
            v2x, v2y = c.x - b.x, c.y - b.y
            mag = math.hypot(v1x, v1y) * math.hypot(v2x, v2y)
            if mag < 1e-7:
                continue
            cos_val = max(-1.0, min(1.0, (v1x * v2x + v1y * v2y) / mag))
            angles.append(math.degrees(math.acos(cos_val)))

        if len(angles) < 12:
            raise ValueError(
                "Eklem koordinatları üst üste binmiş veya bozuk (sıfır kemik uzunluğu). Sahte rapor üretilmedi."
            )

        angle_span = max(angles) - min(angles)
        if spec.expected_direction != "hold":
            if angle_span < 8.0 and coord_span < 0.025:
                raise ValueError(
                    "Videoda yeterli hareket tespit edilmedi (statik görüntü). Sahte rapor üretilmedi."
                )
        else:
            # Plank izometrik bir duruş olsa da birebir kopyalanmış sahte kareler reddedilir
            if coord_span < 1e-5 and angle_span < 1e-4:
                raise ValueError(
                    "Kareler birebir aynı (donuk veya yapay kopyalanmış veri). Sahte rapor üretilmedi."
                )

        return self


class ShapContribution(BaseModel):
    feature: str
    label_tr: str
    percentage: float
    impact_points: float
    observed_value: float
    reference_value: float


class AnalysisReportResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    owner_id: int
    athlete_id: int
    sport: str
    side_used: str
    reference_type: str
    alignment_score: float
    breakdown_risk: float
    smart_score: int
    dtw_distance: float
    peak_angle: float
    min_angle: float
    max_angle: float
    frame_count: int
    duration_ms: float
    release_window: dict
    filter_comparison: dict
    feature_metrics: dict
    shap_contributions: list[ShapContribution]
    coaching_summary: str
    coaching_tips: list[str]
    series_data: dict
    created_at: datetime


class AnalysisReportSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    athlete_id: int
    sport: str
    reference_type: str
    alignment_score: float
    breakdown_risk: float
    smart_score: int
    peak_angle: float
    coaching_summary: str
    created_at: datetime
