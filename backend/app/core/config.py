"""
Configuration centralisée via variables d'environnement.
Aucun secret n'est codé en dur.
"""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
    )

    # PostgreSQL
    DATABASE_URL: str

    # Firebase Admin SDK
    FIREBASE_CREDENTIALS_PATH: str = "./firebase-service-account.json"

    # CORS
    ALLOWED_ORIGINS: list[str] = ["http://localhost:5173"]

    # Administrateurs (fallback avant Custom Claims)
    ADMIN_EMAILS: list[str] = ["3d.build.007@gmail.com"]


settings = Settings()  # type: ignore[call-arg]
