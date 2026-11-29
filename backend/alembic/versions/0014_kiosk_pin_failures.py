"""Store temporary kiosk PIN failure counters per tenant, employee and store."""

import sqlalchemy as sa
from alembic import op

revision = "0014_kiosk_pin_failures"
down_revision = "0013_p1_retail_ops_enhancements"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "kiosk_pin_failures",
        sa.Column("tenant_id", sa.Uuid(), sa.ForeignKey("tenants.id"), primary_key=True),
        sa.Column("employee_id", sa.Uuid(), sa.ForeignKey("employees.id"), primary_key=True),
        sa.Column("store_id", sa.Uuid(), sa.ForeignKey("stores.id"), primary_key=True),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("kiosk_pin_failures")
