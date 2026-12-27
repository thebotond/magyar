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
