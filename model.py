"""One small pairwise preference model per context."""
import numpy as np
from sklearn.linear_model import LogisticRegression

MIN_LESSONS = 4
MARGIN = 0.20
RULE = np.array([0.95, 0.65, 1.4, 1.15])
CONTEXTS = {
    "projects": ["Side projects", "Build time", "Project cost", "Learning value", "Portfolio value"],
    "courses": ["Learning resources", "Study time", "Course fee", "Depth", "Practical value"],
}


def features(option):
    # For every coordinate a larger value means a more attractive option.
    return np.array([-option["hours"] / 80, -option["cost"] / 1000,
                     (option["learn"] - 1) / 9, (option["use"] - 1) / 9])


def delta(pair):
    return features(pair["a"]) - features(pair["b"])


def fit(lessons):
    if len(lessons) < MIN_LESSONS:
        return RULE.copy()
    # Mirror the examples, so all-A answers are also a valid training set.
    x = np.array([delta(pair) * (1 if choice == "A" else -1) for pair, choice in lessons])
    y = np.r_[np.ones(len(x)), np.zeros(len(x))]
    model = LogisticRegression(C=2.0, fit_intercept=False, max_iter=500)
    return model.fit(np.vstack((x, -x)), y).coef_[0]


def predict(pair, weights, threshold=MARGIN):
    allowed = [key.upper() for key in ("a", "b") if pair[key]["cost"] <= pair["budget"]]
    if len(allowed) < 2:
        return {"prediction": allowed[0] if allowed else "none", "reason": "budget",
                "eligible": False, "contributions": [], "score": None}
    contributions = weights * delta(pair)
    margin = float(sum(contributions))
    pick = "defer" if abs(margin) < threshold else ("A" if margin > 0 else "B")
    return {"prediction": pick, "reason": "margin", "eligible": True,
            "contributions": contributions.tolist(), "score": margin}


BOUNDS = {"hours": (1, 80), "cost": (0, 1000), "learn": (1, 10), "use": (1, 10)}


def sensitivity(pair, weights, threshold=MARGIN):
    """Find the smallest legal one-feature integer change that flips or defers the forecast.

    Cost moves are capped at the active budget ceiling so no counterfactual breaks feasibility.
    Results describe model behavior only and do not predict a reviewer's real preference.
    """
    base = predict(pair, weights, threshold)
    if not base["eligible"]:
        return {"eligible": False, "reason": "budget", "current": base["prediction"],
                "score": None, "threshold": threshold, "moves": []}
    moves = []
    for side in ("a", "b"):
        for field, (low, high) in BOUNDS.items():
            upper = min(high, pair["budget"]) if field == "cost" else high
            current = int(pair[side][field])
            span = max(1, upper - low)
            best = None
            for step in range(1, max(current - low, upper - current) + 1):
                for value in (current - step, current + step):
                    if value < low or value > upper:
                        continue
                    candidate = {**pair, side: {**pair[side], field: value}}
                    alt = predict(candidate, weights, threshold)
                    if alt["eligible"] and alt["prediction"] != base["prediction"]:
                        best = {
                            "option": side.upper(),
                            "field": field,
                            "from": current,
                            "to": value,
                            "delta": value - current,
                            "from_prediction": base["prediction"],
                            "to_prediction": alt["prediction"],
                            "to_score": round(alt["score"], 4),
                            "relative_change": round(abs(value - current) / span, 4),
                        }
                        break
                if best is not None:
                    moves.append(best)
                    break
    moves.sort(key=lambda m: (m["relative_change"], abs(m["delta"]), m["option"], m["field"]))
    return {"eligible": True, "current": base["prediction"], "score": round(base["score"], 4),
            "threshold": threshold, "moves": moves}
