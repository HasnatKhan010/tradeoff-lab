"""Exercise the HTTP contract against a fresh scratch database."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
import local
from app import app


class WebTests(unittest.TestCase):
    def setUp(self):
        tmp = self.enterContext(tempfile.TemporaryDirectory(dir=local.BASE))
        self.enterContext(patch.object(local, "DB", Path(tmp) / "test.db"))
        self.client = self.enterContext(TestClient(app))

    def test_home(self):
        self.assertIn(app.title, self.client.get("/").text)
        self.assertEqual(self.client.get("/web/app.js").status_code, 200)

    def test_journal_replay_and_blind_forecast(self):
        c = self.client
        a = dict(name="A", cost=180, learn=7, use=9, hours=24)
        b = dict(name="B", cost=290, learn=9, use=6, hours=48)
        for i in range(4):
            trial = c.post("/api/trials", json=dict(context="projects", budget=350,
                                                     a=dict(a, hours=24+i), b=b)).json()
            self.assertNotIn("forecast", trial)
            url = f"/api/trials/{trial['id']}"
            self.assertIn("forecast", c.post(url+"/answer/B").json())
            self.assertEqual(c.post(url+"/answer/A").status_code, 409)
            c.post(url+"/lesson/true")
        replay = c.get(url+"/impact").json()
        self.assertEqual(*replay["courses"])
        self.assertEqual(c.get("/api/history/projects").json()["count"], 4)
        c.post(url+"/lesson/false")
        self.assertEqual(c.get("/api/history/projects").json()["count"], 3)

    def test_private_annotation_and_training_provenance(self):
        c = self.client
        a = dict(name="A", cost=100, learn=6, use=7, hours=20)
        pair = dict(context="projects", budget=200, a=a, b=dict(a, name="B", hours=62))
        url = "/api/trials/" + str(c.post("/api/trials", json=pair).json()["id"])
        note = {"text":"Borrowed hardware"}
        self.assertEqual(c.post(url+"/annotation", json=note).status_code, 409)
        original = c.post(url+"/answer/B").json()
        c.post(url+"/lesson/true").raise_for_status()
        before = c.get("/api/history/projects").json()
        saved = c.post(url+"/annotation", json=note).json()
        self.assertEqual(saved["annotation"], note["text"])
        self.assertEqual(saved["pair"], original["pair"])
        self.assertEqual(saved["forecast"], original["forecast"])
        self.assertEqual(c.get("/api/history/projects").json()["weights"], before["weights"])
        self.assertTrue(c.post(url+"/lesson/false").json()["taught_at"])
        self.assertEqual(c.post(url+"/annotation", json={"text":""}).json()["annotation"], "")
        self.assertEqual(c.post(url+"/annotation", json={"text":"x"*601}).status_code,422)

    def test_sensitivity_respects_blind_forecast_boundary(self):
        c = self.client
        a = dict(name="Editorial toolkit", cost=180, learn=7, use=9, hours=24)
        b = dict(name="Motion study", cost=290, learn=9, use=6, hours=48)
        trial = c.post("/api/trials", json=dict(context="projects", budget=350, a=a, b=b)).json()
        url = f"/api/trials/{trial['id']}"
        self.assertEqual(c.get(url+"/sensitivity").status_code, 409)
        c.post(url+"/answer/A")
        res = c.get(url+"/sensitivity")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body["eligible"])
        self.assertTrue(body["moves"])
        self.assertTrue(body["model_version_matches"])
