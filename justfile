set shell := ["bash", "-euo", "pipefail", "-c"]

fmt:
    golangci-lint fmt

lint:
    golangci-lint run

vet:
    go vet ./...

test:
    go test ./...

check: lint vet test
