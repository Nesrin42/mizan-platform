from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


DEFAULT_INTERESTS = ["basketball", "tennis", "dart", "pushup", "situp", "plank"]


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(40), default="coach", nullable=False)
    interests: Mapped[list[str]] = mapped_column(
        JSON, default=lambda: list(DEFAULT_INTERESTS), nullable=False
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    athletes: Mapped[list["Athlete"]] = relationship(
        "Athlete", back_populates="owner", cascade="all, delete-orphan"
    )
    reports: Mapped[list["AnalysisReport"]] = relationship(
        "AnalysisReport", back_populates="owner", cascade="all, delete-orphan"
    )


class Athlete(Base):
    __tablename__ = "athletes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    branch: Mapped[str] = mapped_column(String(80), nullable=False)
    default_sport: Mapped[str] = mapped_column(String(40), default="basketball", nullable=False)
    meta: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    target_accuracy: Mapped[float] = mapped_column(Float, default=90.0, nullable=False)
    personal_references: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner: Mapped["User"] = relationship("User", back_populates="athletes")
    reports: Mapped[list["AnalysisReport"]] = relationship(
        "AnalysisReport", back_populates="athlete", cascade="all, delete-orphan"
    )


class AnalysisReport(Base):
    __tablename__ = "analysis_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    athlete_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("athletes.id", ondelete="CASCADE"), index=True, nullable=False
    )
    sport: Mapped[str] = mapped_column(String(40), index=True, nullable=False)
    side_used: Mapped[str] = mapped_column(String(16), default="right", nullable=False)
    reference_type: Mapped[str] = mapped_column(String(32), default="standard", nullable=False)

    alignment_score: Mapped[float] = mapped_column(Float, nullable=False)  # Uyum Skoru (0-100)
    breakdown_risk: Mapped[float] = mapped_column(Float, nullable=False)   # Çözülme Riski (%)
    smart_score: Mapped[int] = mapped_column(Integer, nullable=False)      # 0-1000 MİZAN Skoru
    dtw_distance: Mapped[float] = mapped_column(Float, nullable=False)
    peak_angle: Mapped[float] = mapped_column(Float, nullable=False)
    min_angle: Mapped[float] = mapped_column(Float, nullable=False)
    max_angle: Mapped[float] = mapped_column(Float, nullable=False)
    frame_count: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_ms: Mapped[float] = mapped_column(Float, nullable=False)

    release_window: Mapped[dict] = mapped_column(JSON, nullable=False)
    filter_comparison: Mapped[dict] = mapped_column(JSON, nullable=False)
    feature_metrics: Mapped[dict] = mapped_column(JSON, nullable=False)
    shap_contributions: Mapped[list[dict]] = mapped_column(JSON, nullable=False)
    coaching_summary: Mapped[str] = mapped_column(Text, nullable=False)
    coaching_tips: Mapped[list[str]] = mapped_column(JSON, nullable=False)
    series_data: Mapped[dict] = mapped_column(JSON, nullable=False)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    owner: Mapped["User"] = relationship("User", back_populates="reports")
    athlete: Mapped["Athlete"] = relationship("Athlete", back_populates="reports")
