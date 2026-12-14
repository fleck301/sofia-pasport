"""Recount the archived Inspector and Lab decisions without running a model."""

import csv
from collections import Counter
from pathlib import Path


def main():
    with Path(__file__).with_name("cases.csv").open(encoding="utf-8", newline="") as stream:
        cases = list(csv.DictReader(stream))

    if [int(row["case"]) for row in cases] != list(range(1, 51)):
        raise ValueError("Expected one row per case, numbered 1 to 50")

    annotated = [row for row in cases if row["target"] != "0"]
    controls = [row for row in cases if row["target"] == "0"]
    flags = [row["line_" + row["target"]] for row in annotated]
    matches = sum(flag == row["category"] for flag, row in zip(flags, annotated, strict=True))
    flagged_controls = sum(any(row[f"line_{i}"] for i in range(1, 4)) for row in controls)
    print(f"Inspector · отмечена нужная строка: {sum(map(bool, flags))}/{len(annotated)}")
    print(f"Совпала также категория: {matches}/{len(annotated)}")
    print(f"Контрольные тексты с замечаниями: {flagged_controls}/{len(controls)}")

    pairs = Counter((int(row["a_passed"]), int(row["b_passed"])) for row in cases)
    if not pairs.keys() <= {(0, 0), (0, 1), (1, 0), (1, 1)}:
        raise ValueError("Expected binary Lab verdicts")
    print(f"Lab · A: {pairs[1, 1] + pairs[1, 0]}/{len(cases)}")
    print(f"Lab · B: {pairs[1, 1] + pairs[0, 1]}/{len(cases)}")
    print(f"Только A: {pairs[1, 0]}, только B: {pairs[0, 1]}")
    print(f"Оба: {pairs[1, 1]}, ни один: {pairs[0, 0]}")


if __name__ == "__main__":
    main()
