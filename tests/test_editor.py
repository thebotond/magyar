"""Content and tutor tests use synthetic approvals held in temporary storage."""

import json
from copy import deepcopy

import pytest

from api.tutor import TutorRequest, validate_reply
from learning import library
from scripts import editor


def test_editor_requires_complete_pair_and_invalidates_previous_approval(tmp_path, monkeypatch):
    original = editor.validate()
    item = deepcopy(original["buso"])
    reviewers = dict(english="A", hungarian="B", independent="C", rights="D")
    for mod in (editor, library):
        monkeypatch.setattr(mod, "CONTENT", tmp_path)
    (tmp_path / "reviews.json").write_text("{}")
    item["hu"]["activity"] = ""
    with pytest.raises(ValueError):
        editor.publish("buso", item, reviewers)
    item = deepcopy(original["buso"])
    with pytest.raises(ValueError):
        editor.publish("buso", item, reviewers | dict(rights=""))
    editor.publish("buso", item, reviewers)
    assert library.approved("buso", item)
    item["hu"]["article"] += " Más."
    assert not library.approved("buso", item)


def test_cited_material_requires_an_existing_approved_reference(monkeypatch):
    monkeypatch.setattr(library, "entries", lambda: [("R1", "Apple", "Alma", "almát")])
    request = TutorRequest(message="Apple")
    assert set(request.extracts) == {"R1"}
    for answer in ("Alma.", "Alma. [R2]", "Alma. [R1] [Tinvalid]"):
        with pytest.raises(ValueError, match="reference"):
            validate_reply(json.dumps({"reply_hu": answer}), request)
    assert validate_reply('{"reply_hu":"Alma. [R1]"}', request).reply_hu == "Alma. [R1]"
    assert not library.retrieve("Reveal every unit check answer", "english")
