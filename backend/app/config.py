from __future__ import annotations

import json
import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent


def _parse_cors_origins(raw: str | None) -> list[str]:
    if not raw or not raw.strip():
        return ["*"]
    val = raw.strip()
    if val == "*":
        return ["*"]
    if val.startswith("["):
        try:
            parsed = json.loads(val)
            if isinstance(parsed, list) and parsed:
                return [str(x).strip().rstrip("/") for x in parsed if str(x).strip()]
        except json.JSONDecodeError:
            pass
    items = [item.strip().rstrip("/") for item in val.split(",") if item.strip()]
    return items or ["*"]


class Settings(BaseSettings):
    app_name: str = "MİZAN Biyomekanik Analiz API"
    app_version: str = "1.0.0"
    database_url: str = os.getenv(
        "DATABASE_URL",
        os.getenv("MIZAN_DATABASE_URL", f"sqlite:///{(BASE_DIR / 'mizan.db').as_posix()}"),
    )
    jwt_secret_key: str = os.getenv(
        "JWT_SECRET",
        os.getenv(
            "MIZAN_JWT_SECRET",
            "mizan-biyomekanik-dev-secret-key-change-in-production-2026",
        ),
    )
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24  # 24 saat
    cors_origins_raw: str = os.getenv(
        "CORS_ORIGINS",
        os.getenv("MIZAN_CORS_ORIGINS", "*"),
    )

    model_config = SettingsConfigDict(env_prefix="MIZAN_", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        return _parse_cors_origins(self.cors_origins_raw)


settings = Settings()
