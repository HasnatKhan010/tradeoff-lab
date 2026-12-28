import json
import shutil
import subprocess
import unittest
from pathlib import Path

import numpy as np
from model import fit
from simulator import training


@unittest.skipUnless(shutil.which("node"), "Node needed for browser parity checks")
class Review(unittest.TestCase):
    def test_browser_fit_and_temporal_review(self):
        items = training("projects", "explorer")[:30]
        rows = [dict(id=i, pair=p, choice=y, taught=i<24, taught_at="2026-01-01" if i<24 else None,
                     locked="2026-01-01" if i<24 else "2026-02-01", forecast={"eligible":True})
                for i,(p,y) in enumerate(items)]
        pair = rows[-1]["pair"]
        rows.append(dict(rows[-1], id=31, pair=dict(pair, a=pair["b"], b=pair["a"])))
        rows[24]["taught_at"] = "2026-02-02"  # withdrawn, never held out
        rows[25]["choice"] = "tie"
        rows[26]["choice"] = "skip"
        rows[27]["forecast"]["eligible"] = False
        script = """
        const p=require('./web/preference.js'), rows=JSON.parse(require('fs').readFileSync(0,'utf8'))
        const report=p.review(rows,Date.parse('2026-02-01'))
        console.log(JSON.stringify([report,p.fit(rows.slice(0,24)),p.fit(rows.slice(4,24)),
          p.review(rows.slice(0,3),Date.parse('2026-02-01')).ready]))
        """
        report, all_w, recent_w, ready = json.loads(subprocess.check_output(
            ["node", "-e", script], input=json.dumps(rows).encode(), cwd=Path(__file__).parents[1]))
        self.assertFalse(ready)
        self.assertEqual((report["count"],report["recent"]), (24,20))
        self.assertEqual((report["ties"],report["skips"],report["excluded"],report["constrained"]), (1,1,2,1))
        self.assertEqual(len(report["rows"]), 2)
        np.testing.assert_allclose(all_w, fit(items[:24]), atol=.005)
        np.testing.assert_allclose(recent_w, fit(items[4:24]), atol=.005)
