"""A committed prediction is never recalculated for the journal."""
import json
from datetime import datetime, timezone

from local import require
from model import fit, predict, MIN_LESSONS, CONTEXTS


def now():
    return datetime.now(timezone.utc).isoformat()


def initialize(db):
    db.executescript("""
        CREATE TABLE context(name TEXT PRIMARY KEY, version INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE trial(id INTEGER PRIMARY KEY AUTOINCREMENT, context TEXT REFERENCES context,
            pair TEXT NOT NULL, forecast TEXT NOT NULL, model_version INTEGER NOT NULL,
            locked TEXT NOT NULL, choice TEXT CHECK(choice IN ('A','B','tie','skip')),
            answered TEXT, taught INTEGER DEFAULT 0 CHECK(taught IN (0,1)));
    """)
    db.executemany("INSERT INTO context(name) VALUES(?)", [(key,) for key in CONTEXTS])
    migrate(db)


def migrate(db):
    columns = {r["name"] for r in db.execute("PRAGMA table_info(trial)")}
    if "taught_at" not in columns:
        db.execute("ALTER TABLE trial ADD COLUMN taught_at TEXT")
        # Old records have no proof of never having trained a model.
        db.execute("UPDATE trial SET taught_at=? WHERE choice IN ('A','B')", (now(),))
    if "annotation" not in columns:
        db.execute("ALTER TABLE trial ADD COLUMN annotation TEXT NOT NULL DEFAULT ''")


def annotate(db, trial, text):
    row = get(db, trial)
    require(row["choice"] is not None, "Choose before writing a note.", 409)
    db.execute("UPDATE trial SET annotation=? WHERE id=?", (text.strip(), trial))
    return public(get(db, trial))


def lessons(db, context, omit=None):
    rows = db.execute("SELECT id,pair,choice FROM trial WHERE context=? AND taught=1 ORDER BY id", (context,))
    return [(json.loads(r["pair"]), r["choice"]) for r in rows if r["id"] != omit]


def get(db, trial):
    r = db.execute("SELECT * FROM trial WHERE id=?", (trial,)).fetchone()
    require(r)
    return r


def public(row):
    data = dict(row)
    data["pair"] = json.loads(data["pair"])
    raw = json.loads(data.pop("forecast"))
    # Withhold even the score and contribution signs until the first response.
    if data["choice"] is not None:
        data["forecast"] = raw
    return data


def lock(db, pair):
    context = pair["context"]
    examples = lessons(db, context)
    version = db.execute("SELECT version FROM context WHERE name=?", (context,)).fetchone()[0]
    forecast = predict(pair, fit(examples))
    forecast["model"] = "Personal" if len(examples) >= MIN_LESSONS else "Fixed rule"
    forecast["lessons"] = len(examples)
    trial = db.execute("""INSERT INTO trial(context,pair,forecast,model_version,locked)
        VALUES(?,?,?,?,?)""", (context, json.dumps(pair), json.dumps(forecast), version, now())).lastrowid
    return public(get(db, trial))


def answer(db, trial, choice):
    require(choice in ("A", "B", "tie", "skip"), "Invalid response.", 422)
    get(db, trial)
    row = db.execute("UPDATE trial SET choice=?,answered=? WHERE id=? AND choice IS NULL", (choice, now(), trial))
    require(row.rowcount == 1, "This comparison already has an answer.", 409)
    return public(get(db, trial))


def eligible(row):
    return row["choice"] in ("A", "B") and json.loads(row["forecast"])["eligible"]


def teach(db, trial, enabled):
    row = get(db, trial)
    require(eligible(row), "Only feasible A/B choices can become lessons.", 422)
    if row["taught"] != enabled:
        db.execute("UPDATE trial SET taught=?, taught_at=CASE WHEN ? THEN ? ELSE taught_at END WHERE id=?",
                   (enabled, enabled, now(), trial))
        db.execute("UPDATE context SET version=version+1 WHERE name=?", (row["context"],))
    # Refit on demand. The small journal is the only source of training state.
    return public(get(db, trial))


def delete(db, trial):
    if get(db, trial)["taught"]:
        teach(db, trial, False)
    db.execute("DELETE FROM trial WHERE id=?", (trial,))


def dashboard(db, context):
    rows = list(db.execute("SELECT * FROM trial WHERE context=? ORDER BY id DESC", (context,)))
    valid = [r for r in rows if eligible(r)]
    guesses = [r for r in valid if json.loads(r["forecast"])["prediction"] in ("A", "B")]
    correct = sum(json.loads(r["forecast"])["prediction"] == r["choice"] for r in guesses)
    taught = lessons(db, context)
    return dict(trials=[public(r) for r in rows], weights=fit(taught).tolist(), count=len(taught),
                eligible=len(valid), issued=len(guesses), correct=correct, deferred=len(valid)-len(guesses),
                ties=sum(r["choice"] == "tie" for r in rows), skips=sum(r["choice"] == "skip" for r in rows))
