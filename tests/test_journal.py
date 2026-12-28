import unittest

import numpy as np
from fastapi import HTTPException
from local import connect
import journal
from model import fit, predict, RULE, sensitivity
from simulator import reverse, training


class TrialTests(unittest.TestCase):
    def setUp(self):
        self.db = connect()
        journal.initialize(self.db)
        self.addCleanup(self.db.close)
        self.examples = training("projects", "explorer")
        self.pair = self.examples[0][0]

    def record(self, pair, choice):
        row = journal.lock(self.db, pair)
        return journal.answer(self.db, row["id"], choice)

    def test_no_preview_or_second_response(self):
        row = journal.lock(self.db, self.pair)
        self.assertNotIn("forecast", row)
        self.assertNotIn("forecast", journal.dashboard(self.db, "projects")["trials"][0])
        with self.assertRaises(HTTPException):
            journal.teach(self.db, row["id"], True)
        journal.answer(self.db, row["id"], "A")
        with self.assertRaises(HTTPException):
            journal.answer(self.db, row["id"], "B")

    def test_ties_and_skips_are_not_lessons(self):
        for y in ("tie", "skip"):
            r = self.record(self.pair, y)
            with self.assertRaises(HTTPException):
                journal.teach(self.db, r["id"], True)

    def test_budget_first(self):
        p = dict(self.pair, budget=100, a=dict(self.pair["a"], cost=101), b=dict(self.pair["b"], cost=100))
        self.assertEqual(predict(p, RULE)["prediction"], "B")
        self.assertEqual(predict(dict(p, budget=99), RULE)["prediction"], "none")
        r = self.record(p, "A")
        with self.assertRaises(HTTPException):
            journal.teach(self.db, r["id"], True)

    def test_fallback_symmetry_and_deferral(self):
        np.testing.assert_allclose(fit(self.examples[:3]), RULE)
        w = fit(self.examples[:10])
        self.assertAlmostEqual(predict(self.pair, w)["score"], -predict(reverse(self.pair), w)["score"])
        self.assertEqual(predict(dict(self.pair, b=self.pair["a"]), w)["prediction"], "defer")

    def test_withdrawal_preserves_original_forecast_and_other_context(self):
        before = journal.dashboard(self.db, "courses")
        for pair, choice in self.examples[:4]:
            r = self.record(pair, choice)
            journal.teach(self.db, r["id"], True)
        self.assertFalse(np.allclose(journal.dashboard(self.db, "projects")["weights"], RULE))
        journal.teach(self.db, r["id"], False)
        withdrawn = journal.public(journal.get(self.db, r["id"]))
        self.assertIsNotNone(withdrawn["taught_at"])
        self.assertEqual(dict(r, taught_at=withdrawn["taught_at"]), withdrawn)
        np.testing.assert_allclose(journal.dashboard(self.db, "projects")["weights"], RULE)
        self.assertEqual(before, journal.dashboard(self.db, "courses"))

    def test_legacy_migration_preserves_blind_and_answered_trials(self):
        answered = self.record(self.pair, "B")
        pending = journal.lock(self.db, self.pair)
        for column in ("taught_at", "annotation"):
            self.db.execute(f"ALTER TABLE trial DROP COLUMN {column}")
        journal.migrate(self.db)
        journal.migrate(self.db)
        old = journal.public(journal.get(self.db, answered["id"]))
        self.assertTrue(old["taught_at"])
        self.assertEqual(old["forecast"], answered["forecast"])
        self.assertEqual(pending, journal.public(journal.get(self.db, pending["id"])))

    def test_deleting_removes_training_record(self):
        r = self.record(self.pair, "A")
        journal.teach(self.db, r["id"], True)
        journal.delete(self.db, r["id"])
        self.assertFalse(journal.lessons(self.db, "projects"))

    def test_sensitivity_moves_are_legal_and_verified(self):
        pair = {
            "context": "projects",
            "budget": 350,
            "a": {"name": "Editorial toolkit", "hours": 24, "cost": 180, "learn": 7, "use": 9},
            "b": {"name": "Motion study", "hours": 48, "cost": 290, "learn": 9, "use": 6},
        }
        report = sensitivity(pair, RULE)
        self.assertTrue(report["eligible"])
        self.assertEqual(report["current"], "A")
        self.assertTrue(report["moves"])
        for move in report["moves"]:
            side = move["option"].lower()
            candidate = {**pair, side: {**pair[side], move["field"]: move["to"]}}
            if move["field"] == "cost":
                self.assertLessEqual(move["to"], pair["budget"])
            check = predict(candidate, RULE)
            self.assertTrue(check["eligible"])
            self.assertEqual(check["prediction"], move["to_prediction"])
            self.assertNotEqual(check["prediction"], report["current"])

        flipped = sensitivity(reverse(pair), RULE)
        self.assertEqual(
            sorted((abs(m["delta"]), m["field"], m["to_prediction"]) for m in report["moves"]),
            sorted((abs(m["delta"]), m["field"], {"A": "B", "B": "A"}.get(m["to_prediction"], m["to_prediction"]))
                   for m in flipped["moves"]),
        )

    def test_sensitivity_skips_budget_constrained_pair(self):
        p = dict(self.pair, budget=100, a=dict(self.pair["a"], cost=101), b=dict(self.pair["b"], cost=100))
        report = sensitivity(p, RULE)
        self.assertFalse(report["eligible"])
        self.assertEqual(report["moves"], [])
