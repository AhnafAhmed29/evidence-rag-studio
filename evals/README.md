# Engineering evaluation

The dataset contains **40 authored synthetic questions and 27 source documents**. These fictional policies
are redistributable Apache-2.0 fixtures and do not describe a real organization.

| Kind | Cases | Purpose |
|---|---:|---|
| Direct | 12 | Literal retrieval |
| Paraphrase | 12 | Wording changes that challenge lexical/hash retrieval |
| Multiple documents | 8 | Retrieve both annotated supporting passages |
| Unanswerable | 8 | Expose related-text answers when the requested fact is absent |

Twelve distractor documents discuss similar topics without providing the current operational facts.
The set is an engineering challenge, not an independently sampled benchmark or a quality certification.

From `services/backend`:

```bash
uv run python -m app.evaluation --output ../../evals/results/local/run.json
```

The UI submits a background evaluation and polls the owner-scoped job. Both paths use the production
ingestion/retrieval functions in an isolated temporary SQLite database, even when the main deployment
uses PostgreSQL. They use extractive answering and make no paid API calls. They do not evaluate your uploads.

- Recall@5/10 averages the fraction of a question's annotated reference passages retrieved. A reference
  must match the exact canonical quote and expected document. Multiple-source questions have two references.
- MRR uses the first matching passage. `complete_evidence_at_5` separately measures whether every reference
  was found. These retrieval metrics use the 32 answerable questions.
- Abstention accuracy is the fraction of the 8 unanswerable questions receiving `insufficient_evidence=true`.
  `answerable_abstention_rate` measures refusals on answerable questions. Per-case records are exported.
- Confidence intervals use 2,000 deterministic question-level percentile bootstrap samples (95%, seed 0).
  They describe uncertainty within this fixture set, not population-level generalization or significance
  between correlated modes. Inspect paired per-case results before making comparisons.
- Reference-text match is literal matching of all expected answer sentences; it is not a human correctness score.
- Human citation precision/recall, unsupported-claim rate, and answer correctness remain null without labels.
- P50/P95 cover retrieval and extractive answering; indexing and initial model downloads are excluded.

Fixture passage IDs are content-keyed to document name and ordinal, so score ties are reproducible across
fresh evaluation databases. Each manifest records question, corpus, and configuration hashes, model identities, time, platform, Python,
package versions, and Git commit when present. Local outputs are ignored by Git. The current measured
hashing reference is `results/reference/offline-v2.json`. Existing `offline.json` and `semantic.json` are
**historical six-case v1 results**; their scores must not be compared to v2 as if the datasets were identical.
No trained semantic-model v2 run is claimed in this update.

The default answerer intentionally remains a simple sentence-overlap baseline. Its poor unanswerable-case
results are retained rather than adjusting the fixture to inflate a score. Improving abstention needs
separate calibration/validation data and changes to the answerer, not guessed confidence thresholds.

`fixtures/` contains the original native/rotated PDF and scanned PDF/image samples used for geometry/OCR tests.
`fixtures/windows-encoding.pdf` is a synthetic native-text PDF whose font map yields an accented
letter and a CJK character. It exercises indexing and citation offsets through a Windows code page.
