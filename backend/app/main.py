from __future__ import annotations

from contextlib import asynccontextmanager
from typing import Literal

import numpy as np
from fastapi import Depends, FastAPI, HTTPException, Query, Response, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.analysis_engine import run_biomechanical_analysis
from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.config import settings
from app.database import get_db, init_db
from app.models import AnalysisReport, Athlete, User
from app.reports_export import generate_report_csv, generate_report_pdf
from app.schemas import (
    AnalysisReportResponse,
    AnalysisReportSummary,
    AnalysisRequest,
    AthleteCreate,
    AthleteResponse,
    AthleteUpdate,
    TokenResponse,
    UserInterestsUpdate,
    UserLogin,
    UserRegister,
    UserResponse,
)
from app.sports_config import SPORTS


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    description=(
        "MİZAN Biyomekanik Analiz Platformu arka yüz API'si: "
        "SQLite/SQLAlchemy veri deposu, bcrypt+JWT güvenlik, "
        "Tek Euro Filtresi + DTW + scikit-learn/SHAP analiz motoru ve Türkçe PDF/CSV raporlama."
    ),
    lifespan=lifespan,
)

_cors_origins = settings.cors_origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials="*" not in _cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


def _get_owned_athlete(db: Session, athlete_id: int, user_id: int) -> Athlete:
    athlete = db.get(Athlete, athlete_id)
    if athlete is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sporcu kaydı bulunamadı.",
        )
    if athlete.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu sporcu verisine erişim yetkiniz yok.",
        )
    return athlete


def _get_owned_report(db: Session, report_id: int, user_id: int) -> AnalysisReport:
    report = db.get(AnalysisReport, report_id)
    if report is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Analiz raporu bulunamadı.",
        )
    if report.owner_id != user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bu analiz raporuna erişim yetkiniz yok.",
        )
    return report


# ---------------------------------------------------------------------------
# Sistem & Branş Bilgileri
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.app_version,
        "sports": list(SPORTS.keys()),
    }


@app.get("/api/sports")
def list_sports() -> list[dict]:
    return [
        {
            "key": s.key,
            "name_tr": s.name_tr,
            "category": s.category,
            "triplet_label": s.triplet_label,
            "min_angle": s.min_angle,
            "max_angle": s.max_angle,
            "ideal_angle": s.ideal_angle,
        }
        for s in SPORTS.values()
    ]


# ---------------------------------------------------------------------------
# Kimlik Doğrulama & Kullanıcı Tercihleri (bcrypt + JWT)
# ---------------------------------------------------------------------------

@app.post("/api/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    existing = db.scalar(select(User).where(User.email == payload.email.lower()))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Bu e-posta adresi zaten kayıtlı.",
        )

    user = User(
        email=payload.email.lower(),
        full_name=payload.full_name,
        hashed_password=hash_password(payload.password),
        role=payload.role,
        interests=list(payload.interests),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user_id=user.id, email=user.email)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@app.post("/api/auth/login", response_model=TokenResponse)
def login(payload: UserLogin, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="E-posta veya şifre hatalı.",
        )
    token = create_access_token(user_id=user.id, email=user.email)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@app.get("/api/auth/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.put("/api/auth/interests", response_model=UserResponse)
def update_interests(
    payload: UserInterestsUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    current_user.interests = list(payload.interests)
    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return current_user


# ---------------------------------------------------------------------------
# Sporcu Yönetimi (Kullanıcıya Özel Sahiplik Kontrolü)
# ---------------------------------------------------------------------------

@app.get("/api/athletes", response_model=list[AthleteResponse])
def list_athletes(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Athlete)
        .where(Athlete.owner_id == current_user.id)
        .order_by(desc(Athlete.created_at))
    ).all()
    return list(rows)


@app.post("/api/athletes", response_model=AthleteResponse, status_code=status.HTTP_201_CREATED)
def create_athlete(
    payload: AthleteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    athlete = Athlete(
        owner_id=current_user.id,
        name=payload.name,
        branch=payload.branch,
        default_sport=payload.default_sport,
        meta=payload.meta,
        target_accuracy=payload.target_accuracy,
        personal_references={},
    )
    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    return athlete


@app.get("/api/athletes/{athlete_id}", response_model=AthleteResponse)
def get_athlete(
    athlete_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_owned_athlete(db, athlete_id, current_user.id)


@app.put("/api/athletes/{athlete_id}", response_model=AthleteResponse)
def update_athlete(
    athlete_id: int,
    payload: AthleteUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    athlete = _get_owned_athlete(db, athlete_id, current_user.id)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(athlete, field, value)
    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    return athlete


@app.delete("/api/athletes/{athlete_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_athlete(
    athlete_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    athlete = _get_owned_athlete(db, athlete_id, current_user.id)
    db.delete(athlete)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Biyomekanik Analiz Motoru Uç Noktası
# ---------------------------------------------------------------------------

@app.post("/api/analyze", response_model=AnalysisReportResponse, status_code=status.HTTP_201_CREATED)
def analyze_movement(
    payload: AnalysisRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    athlete = _get_owned_athlete(db, payload.athlete_id, current_user.id)

    # Kişisel referans eğrisi varsa yükle
    personal_refs = dict(athlete.personal_references or {})
    personal_curve = personal_refs.get(payload.sport)

    # Sporcunun aynı branştaki son analizlerini kişiselleştirilmiş model için çek
    prior_rows = db.scalars(
        select(AnalysisReport)
        .where(
            AnalysisReport.athlete_id == athlete.id,
            AnalysisReport.owner_id == current_user.id,
            AnalysisReport.sport == payload.sport,
        )
        .order_by(desc(AnalysisReport.created_at))
        .limit(20)
    ).all()
    historical = [
        {
            "alignment_score": r.alignment_score,
            "feature_metrics": r.feature_metrics,
        }
        for r in prior_rows
    ]

    result = run_biomechanical_analysis(
        request=payload,
        personal_reference_curve=personal_curve,
        historical_reports=historical,
    )

    report = AnalysisReport(
        owner_id=current_user.id,
        athlete_id=athlete.id,
        sport=payload.sport,
        side_used=result["side_used"],
        reference_type=result["reference_type"],
        alignment_score=result["alignment_score"],
        breakdown_risk=result["breakdown_risk"],
        smart_score=result["smart_score"],
        dtw_distance=result["dtw_distance"],
        peak_angle=result["peak_angle"],
        min_angle=result["min_angle"],
        max_angle=result["max_angle"],
        frame_count=result["frame_count"],
        duration_ms=result["duration_ms"],
        release_window=result["release_window"],
        filter_comparison=result["filter_comparison"],
        feature_metrics=result["feature_metrics"],
        shap_contributions=result["shap_contributions"],
        coaching_summary=result["coaching_summary"],
        coaching_tips=result["coaching_tips"],
        series_data=result["series_data"],
    )
    db.add(report)

    # Yüksek uyumlu atış/tekrarlardan kişisel referans imzasını güncelle
    if result["alignment_score"] >= 78.0:
        new_curve = result["measured_resampled"]
        if personal_curve and len(personal_curve) == len(new_curve):
            blended = (0.7 * np.array(personal_curve) + 0.3 * np.array(new_curve)).round(2).tolist()
            personal_refs[payload.sport] = blended
        else:
            personal_refs[payload.sport] = new_curve
        athlete.personal_references = personal_refs
        db.add(athlete)

    db.commit()
    db.refresh(report)
    return report


# ---------------------------------------------------------------------------
# Raporlar ve PDF / CSV Dışa Aktarma
# ---------------------------------------------------------------------------

@app.get("/api/reports", response_model=list[AnalysisReportSummary])
def list_reports(
    athlete_id: int | None = Query(default=None, gt=0),
    sport: Literal["basketball", "tennis", "dart", "pushup", "situp", "plank"] | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(AnalysisReport).where(AnalysisReport.owner_id == current_user.id)
    if athlete_id is not None:
        _get_owned_athlete(db, athlete_id, current_user.id)
        stmt = stmt.where(AnalysisReport.athlete_id == athlete_id)
    if sport is not None:
        stmt = stmt.where(AnalysisReport.sport == sport)
    stmt = stmt.order_by(desc(AnalysisReport.created_at))
    return list(db.scalars(stmt).all())


@app.get("/api/reports/{report_id}", response_model=AnalysisReportResponse)
def get_report(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _get_owned_report(db, report_id, current_user.id)


@app.delete("/api/reports/{report_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_report(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = _get_owned_report(db, report_id, current_user.id)
    db.delete(report)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/api/reports/{report_id}/pdf")
def export_report_pdf(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = _get_owned_report(db, report_id, current_user.id)
    athlete = _get_owned_athlete(db, report.athlete_id, current_user.id)
    pdf_bytes = generate_report_pdf(report=report, athlete=athlete)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="MIZAN_Rapor_{report.id}.pdf"'
        },
    )


@app.get("/api/reports/{report_id}/csv")
def export_report_csv(
    report_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    report = _get_owned_report(db, report_id, current_user.id)
    athlete = _get_owned_athlete(db, report.athlete_id, current_user.id)
    csv_text = generate_report_csv(report=report, athlete=athlete)
    return Response(
        content=csv_text.encode("utf-8"),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="MIZAN_Rapor_{report.id}.csv"'
        },
    )
