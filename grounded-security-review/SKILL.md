---
name: grounded-security-review
description: Run a rigorous, low-false-positive security review of a codebase using repository/runtime ground truth, domain-aware finder passes, adversarial three-lens verification, and deterministic severity/status resolution. Use when the user asks an AI coding agent to perform a security review, security audit, vulnerability scan, auth/tenant-isolation review, dependency/security triage, or evidence-backed vulnerability verification for a repo or app.
---

# Grounded Security Review

Execute the method defined in `references/method.md`. Read that file when the user asks for a full review, a serious vulnerability triage, or evidence-backed verification. It is the source of truth for the phases, output schemas, severity rubric, and deterministic resolution procedure.

## How to run it here

1. **Phase 0 — ground truth (do this first).** Capture repository truth (git: current/deployed commit, tracked status of `.env`/config, `git log` for suspected committed secrets, lockfiles) and, if the user grants read-only live access, runtime truth (env flags, DB row-security state, edge headers, exposed ports, dependency audit). Save it as the ground-truth snapshot. Build a refuted-seeds list. **Prefix this snapshot + the refuted-seeds + the `file-on-disk != committed` warning to every finder and verifier prompt.**

2. **Phases 1–2 — fan out.** If native agents/subagents/background tasks are available, launch one finder per attack dimension in parallel, pass each a running `SEEN_DEDUP_KEYS` ledger, and loop each until two dry rounds. Otherwise run dimensions sequentially with separate notes. Finders emit only structured JSON candidates.

3. **Phases 4–6 — dedup, verify, resolve.** Dedup by root cause. For each material finding, run the three lenses (exploitability / live-state / severity) **independently** — each tries to refute. Then apply the **ordered, first-match resolution procedure** in Phase 6 exactly (it is a pure function of the three votes — do not improvise status or severity).

4. **Phases 8–9 — checkpoint and report.** Checkpoint after each stage so an interrupted run resumes instead of rescanning. Produce the report with Confirmed / Needs-Info / **Unverified-Candidate** / Refuted sections — never collapse unverified into refuted.

## Guardrails

- Read-only: no code changes, no destructive commands, never print secret values.
- Never assign CRITICAL/HIGH to a config/secret/dependency/RLS/deployment claim without live-state support.
- Prefer fewer verified findings over many speculative ones; state plainly what was not tested.
