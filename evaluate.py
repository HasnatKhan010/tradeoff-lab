"""A predeclared time split by family. Measure agreement and coverage together."""
import json
import journal
from local import connect
from simulator import SEED, PERSONAS, training, score
from model import fit, RULE, MARGIN, MIN_LESSONS, predict


def run():
    report = {"seed": SEED, "threshold": MARGIN, "minimum": MIN_LESSONS, "synthetic": {}}
    for persona in PERSONAS:
        data = {}
        examples = {ctx: training(ctx, persona) for ctx in PERSONAS[persona]}
        # Pick the first genuine error after warm-up using only the training prefix.
        for ctx, items in examples.items():
            models = {"rule": RULE, "initial": fit(items[:4]), "personal": fit(items)}
            data[ctx] = {name: score(ctx, weights, persona) for name, weights in models.items()}
            data[ctx]["training_count"] = len(items)
            data[ctx]["invalid_learned"] = sum(
                y not in ("A", "B") or not predict(pair, RULE)["eligible"] for pair,y in items)
            assert not data[ctx]["invalid_learned"]
            for name in models:
                assert not data[ctx][name]["violations"] and not data[ctx][name]["asymmetric"]
        items = examples["projects"]
        idx = next(i for i in range(4, len(items)) if predict(items[i][0], fit(items[:i]))["prediction"]
                   in ({"A","B"} - {items[i][1]}))
        db = connect()
        journal.initialize(db)

        def record(example):
            pair, choice = example
            key = journal.lock(db, pair)["id"]
            journal.answer(db, key, choice)
            return key

        def snapshot(ctx):
            return score(ctx, fit(journal.lessons(db, ctx)), persona)

        for example in items[:idx] + examples["courses"][:4]:
            journal.teach(db, record(example), True)
        key = record(items[idx])
        change = {"lesson_number": idx + 1, "choice": items[idx][1],
                  "before": snapshot("projects"), "other_before": snapshot("courses")}
        journal.teach(db, key, True)
        change.update(after=snapshot("projects"), other_after=snapshot("courses"))
        journal.teach(db, key, False)
        change["withdrawn"] = snapshot("projects")
        assert change["withdrawn"] == change["before"] and change["other_before"] == change["other_after"]
        data["correction"] = change
        db.close()
        report["synthetic"][persona] = data
    return report


if __name__ == "__main__":
    print(json.dumps(run(), indent=2))
