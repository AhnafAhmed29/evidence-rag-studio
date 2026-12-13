"""CLI: uv run python -m app.evaluation --output ../../evals/results/local/run.json."""

import argparse
import json
from pathlib import Path

from app.core.config import Settings
from app.evaluation.runner import run_evaluation

parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, required=True)
args = parser.parse_args()
result = run_evaluation(Settings())
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps(result, indent=2) + "\n", "utf-8")
print(json.dumps({"output": str(args.output), "modes": len(result["runs"])}))
