import pytest

from flick import settings


@pytest.fixture(autouse=True)
def own_settings(tmp_path, monkeypatch):
    """No test reads or changes what the user chose, or the timings of their machine."""
    monkeypatch.setattr(settings, "HOME", tmp_path / ".flick")
