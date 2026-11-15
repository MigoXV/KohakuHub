SHELL := /bin/bash
.PHONY: install build backend dev test test-backend test-ui lint
install:
	poetry install
	pnpm --dir src/web install --frozen-lockfile
build:
	pnpm --dir src/web run build
backend: build
	poetry run kohaku-hub serve --host 0.0.0.0 --port 48888
dev:
	pnpm --dir src/web run dev --host 0.0.0.0
test-backend:
	poetry run pytest $(if $(TEST_PATH),$(TEST_PATH),tests) -q
test-ui:
	pnpm --dir src/web run test
test: test-backend test-ui
lint:
	pnpm --dir src/web run lint
