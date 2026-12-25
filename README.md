# Tradeoff Lab

[![CI](https://github.com/HasnatKhan010/tradeoff-lab/actions/workflows/checks.yml/badge.svg)](https://github.com/HasnatKhan010/tradeoff-lab/actions/workflows/checks.yml)
![Python 3.12](https://img.shields.io/badge/python-3.12-3776AB?logo=python&logoColor=white)
![scikit-learn](https://img.shields.io/badge/model-scikit--learn-F7931E?logo=scikitlearn&logoColor=white)
![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)

Record a forecast before choosing. Teach the model only when the choice is worth remembering.

**scikit-learn · SQLite · FastAPI** · Local single-user application · Python 3.12

![Tradeoff Lab main screen](docs/home.png)

[Product blueprint and learning issues](docs/BLUEPRINT.md) · [Measured results](docs/BENCHMARK.md) · [Machine-readable report](docs/results.json)

## Run locally

Open a terminal inside this repository. Create a virtual environment once.

```sh
python -m venv .venv
```

Activate with `source .venv/bin/activate` on macOS or Linux, or `.venv\Scripts\Activate.ps1` in Windows PowerShell. If your system uses `python3`, use it to create the environment.

```sh
python -m pip install -r requirements.txt
python -m uvicorn app:app --host 127.0.0.1 --port 8102
```

Open [the app](http://127.0.0.1:8102/) or inspect [the local API](http://127.0.0.1:8102/docs). Press Ctrl+C to stop. The app requires no API key or remote model. Installing dependencies normally requires internet access.

## Try it

1. Open **Side projects**. Click either option name to edit it. Start at $350 and compare the editorial toolkit with the motion study. Optionally load [a sample passage](samples/evidence.json) using **Attach evidence**.
2. Lock the prediction, make an independent choice and inspect the signed contributions. Select **Teach this choice**. Open **Replay impact** to compare a fictional explorer’s held-out cases.
3. Make three different feasible comparisons and teach them. The next prediction uses the fitted weights. A tie, skip or budget-constrained pair cannot train the model.
4. Open **Journal**, withdraw a lesson and inspect **Model**. With only three active lessons the fixed rule returns. The original prediction is preserved. Switch to **Learning resources** to check isolation.

![Replay comparing the selected example in both contexts](docs/replay.png)

**Optional handoff** · After an A or B choice, use **Export decision**. Load that JSON in Design Pick under **Brief notes**. It includes the chosen option and any attached reference. The handoff carries no fitted weights.

## Learn from the code

Start with `model.py` for scoring, `journal.py` for state transitions and `simulator.py` for chronological families. The interface is in `web/app.js`.

**First exercise · Set the ceiling to $179, then $180, then $290. Predict which options remain feasible before locking each trial.**

Run these commands in the activated environment. Tests and evaluation use disposable data and leave your journal or library untouched.

```sh
python -m unittest discover -s tests -v
python evaluate.py
```

## License

Licensed under the [MIT License](LICENSE).

## Storage and limits

The first launch creates `data/studio.sqlite3`. Set `STUDIO_DB` to another new path before launch for a separate practice database. Stop the server before copying a database. The data folder is ignored by Git. A downloaded handoff is an independent copy and may contain private material.

This is a working learning project for one trusted local user with a small collection. Keep it on loopback. It has no account system, multi-user permissions, encrypted storage or deployment configuration. Results in this repository come from fictional examples. No user study has been run.
