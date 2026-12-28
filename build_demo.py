"""Build a static app with only public, synthetic reference data."""
import json
import shutil
from pathlib import Path

from model import CONTEXTS
from simulator import families

site = Path("_site")
site.mkdir(exist_ok=True)
for asset in ("work.js","work.css","app.js", "base.css", "common.js", "style.css", "preference.js", "logo.svg",
              "font.css", "OFL.txt", "forms.js"):
    shutil.copy(Path("web") / asset, site / asset)
shutil.copy("demo.js", site)
seed = {key: [{"pair": pair, "choice": choice} for i, pair, choice in families(key) if i >= 96]
        for key in CONTEXTS}
(site / "fixtures.js").write_text("const fixtures = " + json.dumps(
    {"names": CONTEXTS, "replay": seed}) + ";\n", encoding="utf8")
html = Path("web/index.html").read_text(encoding="utf8").replace("/web/", "./")
html = html.replace('<script defer src="./app.js">', '<script defer src="./fixtures.js"></script>\n'
                    '  <script defer src="./demo.js"></script>\n  <script defer src="./app.js">')
html = html.replace("Local journal", "Demo · Resets on reload")
html = html.replace('<body>', '<body><a class="cloud-entry" href="https://fieldwork-studio-hk.vercel.app/" '
                    'style="display:block;padding:7px 12px;background:#193a33;color:white;text-align:center;font:14px system-ui">'
                    'Sign in to save and share work in Fieldwork Studio ↗</a>')
(site / "index.html").write_text(html, encoding="utf8")
