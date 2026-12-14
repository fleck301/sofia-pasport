import os
from pathlib import Path
from tempfile import TemporaryDirectory

import pytest


def pytest_configure(config):
    db_dir = TemporaryDirectory()
    config.add_cleanup(db_dir.cleanup)
    os.environ["SOFIA_DB"] = str(Path(db_dir.name) / "center.db")
    os.environ["PASSPORT_DB"] = str(Path(db_dir.name) / "passport.db")
    os.environ["SOFIA_PLAN_PROVIDER"] = "local"


@pytest.fixture
def isolated(monkeypatch, tmp_path):
    import engine
    import server

    monkeypatch.setattr(server, "DB", tmp_path / "demo.db")
    with server.db() as con:
        con.execute("create table records(id integer primary key,kind text,body text,created text)")
    monkeypatch.setattr(engine, "infer", lambda *args: engine.Audit(issues=[]))
    return server.create(
        server.Profile(name="Тест", answer="Мне 26 лет. Люблю читать.", report="Возраст: 62")
    )
