# Worked Example — "Acme Invoicing"

A fictional multi-tenant SaaS (FastAPI + Postgres with Row-Level Security, behind a reverse proxy). This traces three candidate findings through the full method to show the three interesting outcomes: **confirmed**, **refuted** (live-state veto), and **needs-info** (runtime truth unavailable). All data here is invented.

---

## Phase 0 — Ground-Truth Snapshot (prefixed to every prompt)

```
reviewed_commit = a1b2c3d ; deployed_commit = a1b2c3d ; commit_match = yes
LIVE ENV: DEBUG=false, RLS_ENABLED=true, TRUSTED_PROXY_COUNT=1
LIVE DB (Postgres): app_user rolbypassrls=false (RLS genuinely gates the request path)
  invoices.relrowsecurity = true
  exports.relrowsecurity  = FALSE   (table HAS company_id)
EDGE: HSTS + CSP + X-Frame-Options:DENY present; /openapi.json -> SPA index.html (docs disabled)
PORTS: app :8000 and Postgres :5432 are 127.0.0.1-only (filtered externally)

REFUTED-SEEDS:
- ".env committed" -> git ls-files shows untracked; ignored at .gitignore:9; git log --all empty for .env
```

Refuted-seeds + the `file-on-disk != committed` warning travel with every finder and verifier prompt.

---

## Finding 1 — Cross-tenant export listing → **CONFIRMED (HIGH)**

**Finder (D2 — Authorization/IDOR) candidate:**

```json
{ "id": "idor-exports-list", "dimension": "idor", "severity_candidate": "high",
  "file": "app/api/exports.py", "line": 42, "affected_entrypoint": "GET /api/exports",
  "evidence": "rows = db.query(Export).all()   # no company_id filter",
  "exploit_path": "GET /api/exports -> unfiltered query -> returns every tenant's exports",
  "preconditions": "any authenticated user", "impact": "cross-tenant read of all exports",
  "dedup_key": "exports.py::idor", "needs_live_check": false, "confidence": "high" }
```

**Three lenses (each tries to refute):**

| Lens | supports | live_state | vote | reason |
|---|---|---|---|---|
| exploitability | ✅ | n/a | high | auth-only route; `.all()` has no tenant filter and no later scoping |
| live_state | ✅ | true_in_prod | high | code on deployed `a1b2c3d`; **`exports` RLS=FALSE**, so the DB does *not* compensate |
| severity | ✅ | n/a | high | authenticated cross-tenant read; tenant boundary the app relies on is broken |

**Resolution (Phase 6 ordered procedure):** not a runtime-only class → rules 1–3 skip; rule 4 (≥2 support) → **confirmed**. Severity = calibration vote = **high**.

```json
{ "finding_id": "idor-exports-list", "status": "confirmed", "final_severity": "high",
  "resolution_reason": "Cross-tenant read in deployed code; exports RLS is OFF so app-layer is the only (missing) guard." }
```

> **Why live-state matters:** if the snapshot had shown `exports.relrowsecurity = true`, the live-state lens would vote it down — the DB would block the cross-tenant rows despite the unfiltered query — likely flipping this to `needs-info`/`low`. Same code, different deployed reality, different verdict.

---

## Finding 2 — "Hard-coded secret in settings.py" → **REFUTED (live-state veto)**

**Finder (D8 — Secrets/Config) candidate:**

```json
{ "id": "secret-committed-settingskey", "dimension": "config", "severity_candidate": "critical",
  "file": "app/settings.py", "line": 7, "affected_entrypoint": "n/a",
  "evidence": "SECRET_KEY = os.getenv('SECRET_KEY', 'dev-insecure-key')",
  "exploit_path": "fallback secret -> forgeable session tokens",
  "preconditions": "none", "impact": "session forgery if the default is used in prod",
  "dedup_key": "settings.py::secret_exposure", "needs_live_check": true, "confidence": "medium" }
```

**Three lenses:**

| Lens | supports | live_state | vote | reason |
|---|---|---|---|---|
| exploitability | ✅ | n/a | high | a default secret would allow token forgery |
| live_state | ❌ | not_in_prod | info | snapshot shows live env sets `SECRET_KEY` (no secret printed); the default is never used in prod |
| severity | ❌ | n/a | low | only a risk if the fallback is hit, which live state disproves |

**Resolution:** vuln class is `secret`/`config` (runtime-dependent) and the live-state lens **positively disproves** it → rule 1 → **refuted**.

```json
{ "finding_id": "secret-committed-settingskey", "status": "refuted", "final_severity": "info",
  "resolution_reason": "Live env sets SECRET_KEY; the source default is never reached in prod. Code-default != deployed value." }
```

This is the failure mode the method exists to kill: a one-shot reviewer reports this as CRITICAL from the source default; the live-state veto refutes it.

---

## Finding 3 — "Background job runs without tenant scoping" → **NEEDS-INFO**

Assume live access to the worker/queue was **not** granted (only the app + DB were reachable).

**Finder (D11 — Background Jobs) candidate:**

```json
{ "id": "job-nightly-export-crosstenant", "dimension": "background_job", "severity_candidate": "high",
  "file": "worker/jobs/nightly_export.py", "line": 18, "affected_entrypoint": "cron: nightly_export",
  "evidence": "for c in Company.all(): build_export(c)  # uses an admin DB session that bypasses RLS",
  "exploit_path": "scheduled job -> admin session -> writes exports across tenants",
  "preconditions": "n/a (scheduled)", "impact": "if mis-scoped, exports could leak across tenants",
  "dedup_key": "nightly_export.py::background_job", "needs_live_check": true, "confidence": "medium" }
```

**Three lenses:**

| Lens | supports | live_state | vote | reason |
|---|---|---|---|---|
| exploitability | ✅ | n/a | medium | admin session bypasses RLS; correctness depends on `build_export` self-scoping |
| live_state | — | **unverified** | n/a | worker runtime not reachable; cannot confirm the job is scheduled/deployed or how it's scoped live |
| severity | ✅ | n/a | medium | own-tenant-by-design but a real cross-tenant risk if scoping is wrong |

**Resolution:** runtime-dependent class (`background_job` execution context) with live-state **not** a supporting vote → rule 3 → **needs-info**.

```json
{ "finding_id": "job-nightly-export-crosstenant", "status": "needs-info", "final_severity": "medium",
  "resolution_reason": "Plausible cross-tenant job risk, but worker runtime was not reachable; confirm scheduling + scoping in deployed env before raising." }
```

---

## Report rollup (excerpt)

```
Confirmed:        1 HIGH  (cross-tenant export listing — fix: add company_id filter / enable RLS on exports)
Needs-Info:       1       (nightly_export scoping — needs worker runtime access)
Unverified-Cand.: 0
Refuted:          1       (settings.py default secret — live env sets SECRET_KEY)
```

Three candidates in, **one real HIGH out** — and the method *refuted* a plausible CRITICAL rather than shipping it. That ratio (and the refutations) is the point.
