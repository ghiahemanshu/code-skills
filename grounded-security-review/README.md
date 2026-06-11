# Grounded Security Review

_A multi-agent security review grounded in **deployed reality**, not source-code defaults._

An agent-native method for running a **low-false-positive, evidence-backed security review** of a codebase using native AI agents/subagents — finders that hunt, verifiers that try to *refute*, and a deterministic referee that resolves the votes.

> The goal is **not** to maximize findings. It's to surface real, exploitable, well-supported issues and cleanly separate them from speculation — and to *refute* the plausible-but-wrong ones that single-pass LLM reviews hallucinate.

## Why this is different

Most "AI security review" prompts are one big ask to one model. They over-report and inflate severity because they reason from **source-code defaults** instead of **deployed reality** (`DEBUG=True` in the file ≠ what's running). This method fixes that with four mechanisms:

1. **Ground-truth injection** — capture the *live/deployed* state once (env flags, DB row-security state, edge headers, the actual deployed commit, git-tracked status) and prefix it to **every** agent prompt. An agent can't claim "/docs is exposed" when its prompt states the live probe returned the SPA.
2. **Fan-out by attack dimension, loop until dry** — generic OWASP-style dimensions *plus* domain dimensions derived from the app's own business invariants (the highest-value class — a checklist can't enumerate them). Each finder loops until two consecutive rounds find nothing new; dedup by `file::vuln_class`.
3. **Three-lens verification** — every finding is judged by three independent, *adversarial* verifiers: can you exploit it? is it true in deployed reality? what severity (by a fixed rubric)? Each one tries to **refute** the finding; it's only supported if refutation fails.
4. **Deterministic resolution** — status and severity are computed by an **ordered, first-match decision procedure**, not model intuition. Same three votes → same result, every time. Config/secret/RLS/dependency claims can't be "confirmed" without live-state support.

The payoff: in a real run on a production SaaS, finder agents proposed 7 HIGH candidates; verification **confirmed 3 as HIGH, calibrated the other 4 down to MEDIUM** (real, but over-rated), and **refuted several plausible "criticals"** that earlier passes had reported from source defaults (e.g. "secret committed," "/docs exposed"). The textbook OWASP categories came back clean; the real bugs were in business logic, tenancy, and integrations.

## Quickstart

Use `PROMPT.md` as the canonical method. A capable AI coding agent should execute it natively: capture ground truth with its normal native repository search and read-only runtime tools, fan out to native isolated agents/subagents when available, verify through the three lenses, then apply the deterministic resolver.

For Codex, use the installable skill bundle. For generic repos, `AGENTS.md` points agents to `PROMPT.md`.

## How to run it

| Mode | How | Parallelism |
|---|---|---|
| **Native agent fan-out** | The AI environment launches isolated finder/verifier agents using `PROMPT.md` | Parallel |
| **Codex skill** | Install the lean skill bundle and invoke `$grounded-security-review` | Native to Codex |
| **Single-context fallback** | The agent executes the phases sequentially from `PROMPT.md` | Sequential (correlated verifiers — see caveat) |

## Repo layout

```
PROMPT.md                # the canonical method (phases 0-9) — the heart of the repo
SKILL.md                 # skill wrapper
AGENTS.md                # generic-agent wrapper
schemas/                 # JSON Schemas for finding / verdict / resolution outputs
examples/worked-example.md  # a fictional app run end-to-end (confirmed / refuted / needs-info)
```

## ⚠️ Responsible use

- **Read-only.** The method never changes code, runs destructive commands, or prints secret values.
- **Don't publish your own live findings.** If you run this on your production app, the report contains a map of your *unpatched* vulnerabilities plus infra details. Fix first; share a sanitized retrospective later. Open-source the **method**, not your prod's holes.
- **Authorized targets only.** Run it on code you own or are authorized to assess.

## Caveat on "independent" verifiers

True lens independence requires isolated agent contexts. In **single-context sequential mode** (one chat/session), the same model sees its own prior reasoning, so the three votes are *correlated* — still useful, but weight the live-state lens highest and label results honestly.
