# Archive test fixtures (RFC-019)

## Policy

| Rule | Detail |
|------|--------|
| **V0** | **Pure Rust** in `crates/goofy-archive` tests (`tempfile`) — **no committed binaries** |
| **S3+** | Small `.7z` / `.rar` may be committed here if license permits |
| **CI** | Must **not** depend on host `tar`, `7z`, `unrar` CLI |
| **Size** | Keep each binary **< 50 KiB**; document how to regenerate |

## Layout (planned)

```
test-fixtures/
  README.md           # this file
  minimal.7z          # S3 — optional
  minimal.rar         # S4 — optional
```

## Tests referencing fixtures

| Layer | Location |
|-------|----------|
| Rust V0 | `crates/goofy-archive/` |
| Rust V1 | `crates/goofy-vfs/` |
| Jest V2+ | `src/app/__tests__/vfs-bridge.test.ts` |
| E2E V3 | `e2e/archive-virtual-path.spec.ts` (planned) |

## Commands (RFC-019)

```bash
# J0 / V0
cargo test -p goofy-archive

# V1
cargo test -p goofy-vfs

# Jest (V2+)
pnpm --filter @goofy/desktop test --testPathPattern=archive
```
