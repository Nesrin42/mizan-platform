from __future__ import annotations

import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    app_name: str = "MİZAN Biyomekanik Analiz API"
    app_version: str = "1.0.0"
    database_url: str = f"sqlite:///{(BASE_DIR / 'mizan.db').as_posix()}"
    jwt_secret_key: str = os.getenv(
        "MIZAN_JWT_SECRET",
        "mizan-biyomekanik-dev-secret-key-change-in-production-2026",
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24  # 24 saat
    cors_origins: list[str] = ["*"]

    model_config = SettingsConfigDict(env_prefix="MIZAN_", extra="ignore")


settings = Settings()
