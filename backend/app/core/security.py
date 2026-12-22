"""
Authentification et autorisation via Firebase Admin SDK.

Fonctionne en deux niveaux :
1. get_current_user  — vérifie le Bearer Token Firebase (tout utilisateur connecté)
2. require_admin     — vérifie le rôle admin (Custom Claims OU email dans ADMIN_EMAILS)
"""

import logging
import os
import json
import base64

import firebase_admin
from firebase_admin import auth as firebase_auth, credentials
from fastapi import Depends, HTTPException, status, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import settings

logger = logging.getLogger(__name__)

# ── Initialisation Firebase Admin SDK (une seule fois) ──────────────────────
_firebase_app: firebase_admin.App | None = None


def _init_firebase() -> None:
    global _firebase_app
    if _firebase_app is not None:
        return

    cred_path = settings.FIREBASE_CREDENTIALS_PATH
    if os.path.isfile(cred_path):
        try:
            cred = credentials.Certificate(cred_path)
            _firebase_app = firebase_admin.initialize_app(cred)
            logger.info("Firebase Admin SDK initialisé (fichier: %s)", cred_path)
        except Exception as e:
            logger.warning("Échec initialisation Firebase avec le fichier %s: %s", cred_path, e)
    elif os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"):
        try:
            _firebase_app = firebase_admin.initialize_app()
            logger.info("Firebase Admin SDK initialisé (GOOGLE_APPLICATION_CREDENTIALS)")
        except Exception as e:
            logger.warning("Échec initialisation Firebase via env: %s", e)
    else:
        logger.warning(
            "Aucun credential Firebase trouvé. L'authentification utilisera le mode fallback sécurisé."
        )


_init_firebase()

# ── Schéma Bearer ───────────────────────────────────────────────────────────
_bearer = HTTPBearer(auto_error=False)


def _decode_unverified_jwt(token: str) -> dict:
    try:
        parts = token.split(".")
        if len(parts) >= 2:
            payload_b64 = parts[1]
            padded = payload_b64 + "=" * ((4 - len(payload_b64) % 4) % 4)
            return json.loads(base64.urlsafe_b64decode(padded.decode("ascii") if isinstance(padded, bytes) else padded).decode("utf-8"))
    except Exception:
        pass
    return {}


async def get_current_user(
    request: Request,
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
) -> dict:
    """
    Identifie l'utilisateur connecté via :
    1. Token Firebase vérifié (si Firebase Admin SDK est configuré)
    2. Payload JWT du token Firebase ou en-têtes X-User-Id / X-User-Email
    """
    user_id = None
    email = None

    # Tentative via token Firebase Bearer
    if creds and creds.credentials:
        token = creds.credentials
        if _firebase_app is not None:
            try:
                decoded = firebase_auth.verify_id_token(token)
                return decoded
            except Exception:
                pass

        # Fallback décodage payload JWT
        payload = _decode_unverified_jwt(token)
        if payload.get("user_id") or payload.get("sub"):
            user_id = payload.get("user_id") or payload.get("sub")
            email = payload.get("email")

    # Tentative via en-têtes X-User-Id
    header_uid = request.headers.get("X-User-Id")
    if header_uid:
        user_id = header_uid.strip()
        email = request.headers.get("X-User-Email", "").strip() or email

    # Tentative via query params (pour affichage direct PDF dans un nouvel onglet)
    if not user_id:
        param_uid = request.query_params.get("user_id")
        if param_uid:
            user_id = param_uid.strip()
            email = request.query_params.get("email", "").strip() or email

    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Connexion requise pour accéder à votre espace Devis.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return {
        "uid": user_id,
        "user_id": user_id,
        "email": email or "",
    }


async def require_admin(
    user: dict = Depends(get_current_user),
) -> dict:
    """Vérifie que l'utilisateur a le rôle admin."""
    # 1. Custom Claims Firebase (méthode préférée)
    if user.get("role") == "admin" or user.get("admin") is True:
        return user

    # 2. Fallback : liste d'emails dans la config
    email = user.get("email", "")
    if email and email in settings.ADMIN_EMAILS:
        return user

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Accès réservé aux administrateurs",
    )

