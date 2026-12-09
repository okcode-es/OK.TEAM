"""Shared pytest configuration ensuring deterministic CI-equivalent test isolation.

Prevents local tests from silently reading a developer's untracked `.env` file,
so any missing test secret/config fails locally before reaching GitHub Actions CI.
"""

from __future__ import annotations

import pytest

from app.infrastructure.config import Settings, get_settings


@pytest.fixture(autouse=True, scope="session")
def _isolate_settings_from_dotenv() -> None:
    """Disable `.env` file loading for Settings across the entire test session."""
    Settings.model_config["env_file"] = None
    get_settings.cache_clear()
