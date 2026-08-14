.PHONY: help install dev build preview typecheck test smoke clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-12s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies
	npm install

dev: ## Start the dev server (http://localhost:5176 — check output if taken)
	npm run dev

build: ## Type-check, build for production (dist/) and run the license gate
	npm run build

preview: ## Serve the production build locally
	npm run preview

typecheck: ## Run the TypeScript compiler without emitting
	npm run typecheck

test: ## Run the Vitest suite (sim, save, seeds, strings)
	npm test

smoke: build ## Boot dist/ in headless Chrome, assert zero console errors, screenshot the shelf
	node scripts/smoke.mjs

clean: ## Remove build output, smoke artifacts and dependencies
	rm -rf dist node_modules scripts/smoke-*.png