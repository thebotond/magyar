"""Synthetic ratings exercise both thresholds without granting actual approval."""

import csv

import pytest

from scripts.listeners import score


def test_voice_score_requires_two_perfect_contrast_sets_and_naturalness(tmp_path):
    with pytest.raises(FileNotFoundError):
        score(tmp_path)
    roles = ["private-key", "listener-a", "listener-b", "learner"]
    for role in roles:
        with (tmp_path / (role + ".csv")).open("w") as f:
            writer = csv.writer(f)
            writer.writerow(
                [
                    "clip",
                    "candidate",
                    "item",
                    "reference",
                    "seconds",
                    "transcription",
                    "ease_1_to_5",
                    "naturalness_1_to_5",
                ]
            )
            for voice in ("anna", "imre", "F1", "M1"):
                for item in range(1, 41):
                    wrong = role == "listener-b" and item == 1 and voice == "M1"
                    writer.writerow(
                        [
                            voice + str(item),
                            voice,
                            item,
                            "kór",
                            1,
                            "kor" if wrong else "kór",
                            4,
                            3 if voice == "F1" else 4,
                        ]
                    )
    result = score(tmp_path)
    assert result["anna"]["passed"] and result["imre"]["passed"]
    assert not result["F1"]["passed"]
    assert not result["M1"]["passed"] and result["M1"]["contrasts"] == [16, 15]
