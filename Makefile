SHELL := /bin/bash
PY := .venv/bin/python
BROWSERS := $(or $(XDG_CACHE_HOME),$(HOME)/.cache)/magyarul/browsers

.DEFAULT_GOAL := check
.PHONY: setup check build models browsers e2e run status rehearse

setup:
	./scripts/setup.sh

check:
	.venv/bin/ruff check api adapters tests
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

status:
	curl --noproxy '*' -fsS "http://127.0.0.1:$${MAGYARUL_PORT:-8421}/health"
	@echo

rehearse:
	./scripts/rehearse.sh
