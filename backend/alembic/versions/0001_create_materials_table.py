"""Create materials table

Revision ID: 0001
Revises:
Create Date: 2026-09-24
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "materials",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("nom", sa.String(length=255), nullable=False),
        sa.Column("fabricant", sa.String(length=255), nullable=True),
        sa.Column("categorie", sa.String(length=100), nullable=False),
        sa.Column("densite", sa.Float(), nullable=False),
        sa.Column("reference", sa.String(length=255), nullable=True),
        sa.Column(
            "epaisseurs_mm",
            sa.Text(),
            nullable=True,
            comment="Épaisseurs disponibles, séparées par virgule",
        ),
        sa.Column(
            "actif", sa.Boolean(), nullable=False, server_default=sa.text("true")
        ),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_materials_nom", "materials", ["nom"])
    op.create_index("ix_materials_categorie", "materials", ["categorie"])


def downgrade() -> None:
    op.drop_index("ix_materials_categorie", table_name="materials")
    op.drop_index("ix_materials_nom", table_name="materials")
    op.drop_table("materials")
