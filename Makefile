SHELL := /bin/bash
PY := .venv/bin/python
BROWSERS := $(or $(XDG_CACHE_HOME),$(HOME)/.cache)/magyarul/browsers

.DEFAULT_GOAL := check
.PHONY: setup check build models browsers e2e run tutor-run tutor-probe speech-setup evaluate status rehearse

setup:
	./scripts/setup.sh

check:
	.venv/bin/ruff check api adapters tests scripts learning
	$(PY) -m pytest -W error
	npm --offline --prefix web run typecheck
	npm --offline --prefix web test
	$(MAKE) build

build:
	npm --offline --prefix web run build

models:
	$(PY) -m adapters.inventory

browsers:
	PLAYWRIGHT_BROWSERS_PATH="$(BROWSERS)" web/node_modules/.bin/playwright install --only-shell chromium firefox

e2e: build
	./scripts/e2e.sh

run:
	$(PY) -m api

tutor-run:
	MAGYARUL_TUTOR=1 MAGYARUL_SPEECH=1 $(PY) -m api

speech-setup:
	./scripts/setup_speech.sh --fast-tutor

evaluate:
	@test -n "$(OUTPUT)" || { echo "Set OUTPUT to a private directory outside the checkout."; exit 1; }
	MAGYARUL_TUTOR=1 $(PY) -m scripts.evaluate_tutor --output "$(OUTPUT)"

tutor-probe:
	MAGYARUL_TUTOR=1 $(PY) -m scripts.probe_tutor

status:
	curl --noproxy '*' -fsS "http://127.0.0.1:$${MAGYARUL_PORT:-8421}/health"
	@echo

rehearse:
	./scripts/rehearse.sh
audio:
	OMP_NUM_THREADS=2 OPENBLAS_NUM_THREADS=1 CUDA_VISIBLE_DEVICES="" "$$HOME/.local/share/magyarul/speech/venv/bin/python" -m scripts.render_clips
password:
	$(PY) -m api.access

.PHONY: audio password open start stop model-free content integration verify-audio verify-models backup restore recovery-rehearsal pilot audition-setup audition qualification release-check

open:
	./scripts/open.sh

start stop model-free:
	./scripts/service.sh $@

content:
	$(PY) -m scripts.editor validate

integration:
	$(PY) -m pytest -W error tests/test_access.py tests/test_course.py tests/test_editor.py tests/test_tutor.py tests/test_voice_profiles.py tests/test_recovery.py

verify-audio:
	$(PY) -m scripts.editor validate --audio

verify-models:
	nice -n 15 $(PY) -m scripts.release --models

backup:
	$(PY) -m scripts.backup save

restore:
	@test -n "$(SNAPSHOT)" -a -n "$(DEST)" || { echo "Set SNAPSHOT and a new DEST directory"; exit 2; }
	$(PY) -m scripts.backup restore "$(SNAPSHOT)" "$(DEST)"

recovery-rehearsal:
	$(PY) -m pytest -W error tests/test_recovery.py
	@if [[ -n "$(SNAPSHOT)" ]]; then ./scripts/rollback_rehearsal.sh "$(SNAPSHOT)"; fi

pilot: build
	./scripts/pilot.sh

AUDITION := $(HOME)/.local/share/magyarul/audition/venv
audition-setup:
	python3.12 -m venv "$(AUDITION)"
	"$(AUDITION)/bin/python" -m pip install --require-hashes --only-binary=:all: -r requirements-audition.lock
	"$(AUDITION)/bin/python" -m pip check
	$(PY) -m scripts.voice_assets

audition:
	HF_HUB_OFFLINE=1 CUDA_VISIBLE_DEVICES="" OPENBLAS_NUM_THREADS=1 "$(AUDITION)/bin/python" -m scripts.audition

qualification:
	@test -n "$(OUTPUT)" || { echo "Set OUTPUT to a fresh private directory"; exit 2; }
	MAGYARUL_TUTOR=1 HF_HUB_OFFLINE=1 $(PY) -m scripts.qualify "$(OUTPUT)" --models gemma-4-26b-a4b-qat-q4 qwen3.5-9b-q6_k qwen3.8-27b-ud-q6_k gemma-4-31b-it-q5_k_m
	$(PY) -m scripts.screen "$(OUTPUT)"

release-check:
	$(MAKE) rehearse
	$(MAKE) verify-audio
	$(MAKE) recovery-rehearsal
	$(MAKE) verify-models
	$(MAKE) pilot
	$(PY) -m scripts.release

.PHONY: web-install web-start web-stop web-status
web-install web-start web-stop web-status:
	./scripts/web.sh $@

.PHONY: web-probe
web-probe: web-install build
	./scripts/web_probe.sh
