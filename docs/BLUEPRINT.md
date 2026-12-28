# 02 / Tradeoff Lab · Product and engineering plan

## The product bet

A developer with $350 and a free week is deciding between an editorial toolkit and a motion study. Asking a model first can influence the answer. Let the developer choose independently, reveal a forecast already on record and offer a separate lesson. One unusual weekend should not define all future recommendations.

**Signature interaction** · Open a disagreement in the journal. Replay the same synthetic cases with and without the example. Withdraw it and watch the model change while the recorded prediction stays fixed.

**Primary success measure** · Agreement on future feasible A/B decisions at a stated coverage. A model could achieve high agreement by making almost no predictions. Always display both numbers.

## Interaction contract

| State | Permitted actions | Invariant |
|---|---|---|
| Draft | Edit names, context, feature values and budget. Attach a passage. | Budget is entered explicitly. Attached text has no numerical effect. |
| Locked | Choose A, B, tie or skip. Return later through Journal. | Neither the API response nor history exposes the prediction before the first answer. |
| Answered | Reveal explanation, export a selection, optionally teach. | A second answer returns HTTP 409. A tie, skip or constrained pair cannot train. |
| Taught | Replay impact or withdraw. | One row contributes at most once. |
| Withdrawn | Retain the original decision, teach again or delete. | Prediction, model version and original response are unchanged. |
| Deleted | No further actions on that trial. | The training set, history and metrics omit the deleted row. |

The two color treatments distinguish A and B throughout the flow. Cards change from editable sliders to fixed measurements at lock. Only selecting **Teach this choice** adds a lesson. A user can choose an over-budget option to record a change of plan. It remains ineligible for learning.

## Trace one request

`app.py` validates the pair. `journal.lock` reads taught comparisons from the chosen context, fits or falls back, evaluates feasibility, then saves a JSON snapshot, forecast, time and context model version in SQLite. Only a redacted row goes to the browser. `journal.answer` uses a conditional update where the choice is still null. Teaching and withdrawal change a flag and increment the context version. The next request derives weights from the current flags.

| Field | Scale | Feature preference when weight is positive |
|---|---|---|
| Build or study time | 1–80 hours | Fewer hours |
| Project cost or course fee | $0–1,000 | Lower price |
| Learning value or depth | 1–10 | Greater depth |
| Portfolio or practical value | 1–10 | Higher usefulness |

`features(option) = [-hours/80, -cost/1000, (learn-1)/9, (use-1)/9]`

Subtract B from A. Multiply each difference by its weight, then sum. The opening example has contributions near +0.285, +0.072, −0.311 and +0.383, so A leads by about 0.43. A total with absolute value below 0.20 defers. The score is a margin. It is not a calibrated probability.

With fewer than four eligible lessons the model uses fixed weights [0.95, 0.65, 1.40, 1.15]. With four or more, it fits L2-regularized logistic regression with C = 2 and no intercept on mirrored preferred-minus-rejected vectors. Swapping sides negates the score. An intercept could introduce side bias.

## Rebuild it to learn

| Issue | Build it yourself | Done when |
|---|---|---|
| TL-01 · Constraints | Give both options a shared scale. Test $179, $180 and $290 against the opening pair. | The feasibility check admits neither, only A, then both. |
| TL-02 · Blind prediction | Create the trial table and a redacted read function. | A refresh can reopen a locked trial. A second answer is rejected. |
| TL-03 · Baseline | Write the signed difference function without scikit-learn. | Reversing A and B reverses every contribution. An identical feature vector defers. |
| TL-04 · Learning | Mirror the examples, fit the model and enforce explicit opt-in. | Four eligible lessons activate learning. Removing one falls back to the rule. |
| TL-05 · Evaluation | Generate ordered families and score the same late pairs for each model. | You can show a case where agreement falls, explain coverage and verify the other context stays fixed. |

## Implemented review workflows

After answering, use **Add note** to explain an exception. The note is stored separately from features and never exported or fitted. Under **Model**, select a local cutoff time and run **Review drift**. This read-only browser calculation uses the active lessons taught before that time, compared with the most recent 20 of them. Both fits require four examples. Later answers are held out only if their feature pair has no earlier answered or ever-taught copy. Names, side order and budget changes do not create a new feature pair. Ties, skips and budget cases are reported separately. With 20 or fewer training examples both sets coincide.

Legacy A/B records lack teaching timestamps. The migration conservatively marks them at upgrade time to exclude them from holdout data. Withdrawing retains the timestamp. Deleting a trial removes its history. No actual journal data enters the seeded simulation.

### Original exercises

**First exercise · Explain a near miss.** Add a read-only sensitivity panel that varies one legal feature while holding everything else fixed. Report the smallest one-step change that would switch the forecast, including any deferral region. Verify the proposed change by running `predict`. Never claim that a score shift predicts the user's real behavior.

**Portfolio feature · Review preference drift.** Add a date filter to compare all active lessons with the latest 20. Require at least four in each fit. Replay both on a later untouched time window, show changed decisions side by side and preserve every historical forecast. Do not automatically delete early lessons.

**Research step · Disagreement diary.** Let a consenting reviewer annotate one-off constraints like borrowed equipment. Keep annotations out of training in the first experiment. Split by project family and time, count repeated comparisons once and report ties and skips separately. Never pool a pilot with simulated choices.

## Review questions

- What would go wrong if teaching were the default for every choice?
- Does a larger weight mean more influence when features use different units?
- Why can agreement improve at the same time that coverage drops?
