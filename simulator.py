"""Seeded, fictional choices. A family has an original and a reversed display."""
import random
import numpy as np
from model import delta, predict

SEED = 137
PERSONAS = {
    "explorer": {"projects": [0.4, 0.3, 3.8, 0.6], "courses": [0.5, 0.8, 1.1, 3.7]},
    "pragmatist": {"projects": [3.2, 2.1, 0.6, 1.4], "courses": [0.2, 3.6, 1.2, 0.5]},
}


def families(context, persona="explorer", seed=SEED):
    rng = random.Random(f"{seed}/{context}")
    truth = PERSONAS[persona][context]
    def option():
        return dict(hours=rng.randint(1, 80), cost=rng.randint(0, 1000),
                    learn=rng.randint(1, 10), use=rng.randint(1, 10))
    for i in range(160):
        pair = dict(context=context, a=option(), b=option(), budget=500 if i % 8 == 0 else 1000)
        utility = float(delta(pair) @ truth)
        choice = "skip" if i % 23 == 0 else ("tie" if abs(utility) <= 0.06 else ("A" if utility > 0 else "B"))
        yield i, pair, choice


def reverse(pair):
    return dict(pair, a=pair["b"], b=pair["a"])


def training(context, persona):
    return [(p, y) for i, p, y in families(context, persona) if i < 96
            and y in ("A", "B") and max(p["a"]["cost"], p["b"]["cost"]) <= p["budget"]]


def score(context, weights, persona="explorer"):
    issued = correct = valid = constraints = violations = ties = skips = asymmetric = 0
    for i, p, y in families(context, persona):
        if i < 96:
            continue
        pred = predict(p, weights)
        choice = pred["prediction"]
        if not pred["eligible"]:
            constraints += 1
            violations += choice in ("A","B") and p[choice.lower()]["cost"] > p["budget"]
            continue
        if y in ("tie", "skip"):
            skips += y == "skip"
            ties += y == "tie"
            continue
        valid += 1
        flipped = predict(reverse(p), weights)
        asymmetric += not np.isclose(pred["score"], -flipped["score"])
        if choice in ("A", "B"):
            issued += 1
            correct += choice == y
    return {"accuracy": round(correct / issued, 3) if issued else None, "coverage": round(issued / valid, 3),
            "eligible": valid, "issued": issued, "correct": correct, "deferred": valid-issued,
            "ties": ties, "skips": skips, "constraints": constraints, "violations": violations,
            "asymmetric": int(asymmetric)}
