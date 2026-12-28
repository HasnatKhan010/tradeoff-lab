# Tradeoff Lab

**[Open Fieldwork Studio](https://fieldwork-studio-hk.vercel.app/)** · [Workspace guide](https://github.com/HasnatKhan010/briefshelf-search/tree/main/cloud)

Sign in with a synced passkey, open Tradeoff Lab, and wait for **Synced** before leaving. To collaborate, create a separate workspace under **New workspace → Manage team** and share a single-use invitation. Editors can change all three tools. The GitHub Pages demo is separate and resets on reload.

**Would you choose the faster project or the one that teaches you more?** Tradeoff Lab records a forecast before you answer, reveals what drove it, and lets you decide which choices should shape the next forecast.

[**Try the live demo**](https://hasnatkhan010.github.io/tradeoff-lab/) · [Install locally](#run-locally) · [Model report](docs/BENCHMARK.md) · [Raw results](docs/results.json) · [Product blueprint](docs/BLUEPRINT.md)

[![CI](https://github.com/HasnatKhan010/tradeoff-lab/actions/workflows/checks.yml/badge.svg)](https://github.com/HasnatKhan010/tradeoff-lab/actions/workflows/checks.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-3776AB?logo=python&logoColor=white)
![scikit-learn](https://img.shields.io/badge/model-scikit--learn-F7931E?logo=scikitlearn&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)

[![Compare two side projects using matching time, cost, learning and portfolio controls](docs/home.png)](https://hasnatkhan010.github.io/tradeoff-lab/)

## [Compare up to 30 options under cost and time limits](https://hasnatkhan010.github.io/tradeoff-lab/#planner)

Open **Planner** to start with the current comparison the first time you visit each context. Rename three criteria, enter ratings from 0 to 10 and weight them. Options over either limit are excluded. The weighted mean ranks the rest and the planner checks whether doubling each individual weight changes first place. These ratings are independent of the learned model. **Save plan** downloads editable JSON. **Open plan** restores it after reload. Choose any eligible row to export a Design Pick decision.

## Try a decision

1. Open **Side projects** and set a $350 ceiling. Click an option name to edit it. Type a precise value or move a slider. Swap the options to check the comparison from the other side.
2. Select **Lock prediction**. Choose A, B, tie or skip. The chart shows how each feature contributed to the original forecast. The two shapes identify the options and carry no score.
3. Select **Add note** to record an exception, such as borrowed equipment. Selecting **Teach this choice** separately opts a feasible A/B answer into training.
4. Teach four comparisons in the same context. Open **Model** to see the fitted weights. Open a taught decision in **Journal** and use **Replay impact** to compare the same fictional cases with and without that lesson.
5. Select **Withdraw lesson**. The original choice and forecast stay in the journal. Dropping below four active lessons restores the fixed rule for later forecasts.

Try ceilings of **$179**, **$180** and **$290** on the default pair. Neither, one and then both projects fit. You can still record an over-budget decision, but a constrained pair never trains the model.

![Feature contributions and a replay on the same synthetic pairs](docs/replay.png)

### Shared workspaces

In a connected workspace, edits to comparison drafts, plans, attached evidence, decisions, notes and taught choices sync with the team. Each context has one shared draft and one shared plan. Everyone in the workspace uses the same learned preferences. Your active view and context stay in your tab. Treat notes and evidence as team-visible. The interface hides a locked forecast until the first answer, but members have access to its stored values.

To check the adapter after `python build_demo.py`, run `python trade_adapter_check.py` with Chromium installed for Playwright. This exercises two isolated tabs using an in-memory transport, including a rejected malformed snapshot. It does not contact the hosted database.

### Standalone storage modes

| | Browser demo | Local application |
|---|---|---|
| Decisions and notes | Tab memory, cleared on reload | SQLite on your machine |
| Forecast | JavaScript Newton solver | scikit-learn logistic regression |
| Replay | Seeded explorer examples | Same seeded explorer examples |
| Forecast visibility | Hidden in the interface until you answer | API also withholds it until you answer |

The demo runs entirely in the browser. Use fictional inputs there. The local application is for one person on loopback, without account isolation or database encryption. The two solvers optimize the same objective. Small numerical differences near the decision threshold can change a call.

## How learning works

- **Budget comes first.** Only two affordable options reach the preference model. Ties, skips and budget-limited comparisons are excluded from training.
- **Each context learns separately.** Side projects and learning resources have separate lessons and model versions. Lower time and cost and higher ratings produce positive feature values relative to the other option.
- **Cold start.** The starting weights are 0.95 for time, 0.65 for cost, 1.40 for learning or depth and 1.15 for portfolio or practical value. After four lessons the model fits mirrored feature differences with L2 regularization, C = 2 and no intercept.
- **Close calls.** The model defers when the absolute score is below 0.20. Agreement measures correct calls among issued predictions. Coverage measures issued predictions among eligible answers.
- **Near misses.** Change one feature at a time within its legal range to see what would change the current forecast. This read-only analysis can differ from the locked forecast after a refit.
- **Preference drift.** Select a local cutoff in **Model**. Compare all active lessons taught before it against the latest 20, using later untaught comparisons. The review groups identical feature pairs even when renamed or reversed, excludes previously taught cases, and shows changed calls alongside the real choice. With 20 or fewer earlier lessons the training sets are identical.

### Synthetic evaluation

Seed 137 generates 160 families per context for each fictional persona. Families 0–95 train the models. The remaining 64 per context are held out. All methods use the same test pairs and deferral threshold.

| Explorer, side projects | Agreement | Coverage |
|---|---:|---:|
| Fixed rule | 84.1% | 78.6% |
| First four lessons | 77.1% | 85.7% |
| All 84 eligible training lessons | 100.0% | 98.2% |

The first four lessons reduced agreement even as coverage increased. Across both personas and contexts the benchmark recorded zero budget violations, invalid lessons or score-sign failures. The simulator deliberately uses stable linear preferences. These measurements do not establish accuracy for real people. See [both personas, exclusions and the single-correction experiment](docs/BENCHMARK.md).

## Run locally

Use Python 3.12. From a terminal, clone the repository and create a virtual environment.

```sh
git clone https://github.com/HasnatKhan010/tradeoff-lab.git
cd tradeoff-lab
python -m venv .venv
```

Activate with `.venv\Scripts\Activate.ps1` in PowerShell or `source .venv/bin/activate` in Bash or Zsh.

```sh
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8102
```

Open [Tradeoff Lab](http://127.0.0.1:8102/) or [the API explorer](http://127.0.0.1:8102/docs). Stop with Ctrl+C. No API key or remote inference service is required.

The local database defaults to `data/studio.sqlite3`. Set `STUDIO_DB` before launch to use another file. Back up an existing database before upgrading. Startup adds diary and teaching metadata. Legacy A/B records receive the upgrade timestamp because their teaching history is unknown, which keeps them out of the holdout set. Deleting a trial also deletes its lesson and note.

### Move evidence between projects

**Attach evidence** accepts a passage exported from [BriefShelf](https://github.com/HasnatKhan010/briefshelf-search). Try [the sample JSON](samples/evidence.json). **Export decision** writes a selection and any attached reference for [Design Pick](https://github.com/HasnatKhan010/design-pick-ranker). Diary notes and model weights stay out of the export. Files are snapshots and can contain sensitive source text.

## Test and deploy

```sh
python -m unittest discover -s tests -v
python evaluate.py
python -m pip install playwright
python -m playwright install chromium
python build_demo.py
python browser_check.py --local
```

Install Node.js 22 or newer to include the solver comparison test. The browser suite runs the static demo and an isolated FastAPI server with a disposable database. Preview the built demo using `python -m http.server 8103 --bind 127.0.0.1 --directory _site`.

[CI](.github/workflows/checks.yml) checks the published results against a fresh run. The [Pages workflow](.github/workflows/pages.yml) tests the interface before publishing from main. Its build copies only web assets and generated synthetic cases. Personal databases never go into the site.

## License

[MIT](LICENSE) for the project. The bundled Figtree font uses the [SIL Open Font License](web/OFL.txt).
