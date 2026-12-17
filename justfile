set shell := ["bash", "-euo", "pipefail", "-c"]

fmt:
    golangci-lint fmt

lint:
    golangci-lint run

vet:
    go vet ./...

test:
    go test ./...

web-build:
    cd web && npm ci --silent && npm run build

web-dev:
    cd web && npm run dev

web-test:
    cd web && npm ci --silent && npm test

check: lint vet test web-test
