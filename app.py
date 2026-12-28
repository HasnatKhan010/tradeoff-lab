from typing import Literal
from fastapi import Depends
from pydantic import BaseModel, Field, ConfigDict, model_validator

import journal
from local import application, database, require
from model import CONTEXTS, MIN_LESSONS, fit, sensitivity
from simulator import score

app = application("Tradeoff Lab", journal.initialize, journal.migrate)
app.version = "1.0.0"
Context = Literal["projects", "courses"]


class Option(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=70)
    hours: int = Field(ge=1, le=80)
    cost: int = Field(ge=0, le=1000)
    learn: int = Field(ge=1, le=10)
    use: int = Field(ge=1, le=10)


class Pair(BaseModel):
    context: Context
    budget: int = Field(ge=0, le=1000)
    a: Option
    b: Option
    note: str = Field("", max_length=1600)

    @model_validator(mode="after")
    def different(self):
        if self.a.name.casefold() == self.b.name.casefold():
            raise ValueError("Give each option a different name.")
        return self


@app.get("/api/history/{context}")
def history(context: Context, db=Depends(database)):
    return {**journal.dashboard(db, context), "features": CONTEXTS[context], "minimum": MIN_LESSONS}


@app.post("/api/trials")
def lock(data: Pair, db=Depends(database)):
    return journal.lock(db, data.model_dump())


@app.post("/api/trials/{trial}/answer/{choice}")
def respond(trial: int, choice: Literal["A","B","tie","skip"], db=Depends(database)):
    return journal.answer(db, trial, choice)


@app.post("/api/trials/{trial}/lesson/{enabled}")
def lesson(trial: int, enabled: bool, db=Depends(database)):
    return journal.teach(db, trial, enabled)


class Annotation(BaseModel):
    text: str = Field(max_length=600)


@app.post("/api/trials/{trial}/annotation")
def annotate(trial: int, data: Annotation, db=Depends(database)):
    return journal.annotate(db, trial, data.text)


@app.delete("/api/trials/{trial}")
def remove(trial: int, db=Depends(database)):
    journal.delete(db, trial)
    return {"removed": trial}


@app.get("/api/trials/{trial}/impact")
def replay(trial: int, db=Depends(database)):
    row = journal.get(db, trial)
    require(journal.eligible(row), "Choose a feasible pair.", 422)
    report = {}
    for context in CONTEXTS:
        without = journal.lessons(db, context, omit=trial)
        with_one = without + ([(journal.public(row)["pair"], row["choice"])] if context == row["context"] else [])
        report[context] = [score(context, fit(items)) for items in (without, with_one)]
    return report


@app.get("/api/trials/{trial}/sensitivity")
def near_miss(trial: int, db=Depends(database)):
    row = journal.get(db, trial)
    require(row["choice"] is not None, "Answer the comparison before inspecting sensitivity.", 409)
    data = journal.public(row)
    current_version = db.execute("SELECT version FROM context WHERE name=?", (row["context"],)).fetchone()[0]
    weights = fit(journal.lessons(db, row["context"]))
    return {
        **sensitivity(data["pair"], weights),
        "model_version_matches": row["model_version"] == current_version,
        "note": "Read-only one-feature check on current context weights. Does not predict real behavior.",
    }
