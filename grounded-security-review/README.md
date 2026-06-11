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

## Install

### Codex with npx

```bash
npx github:ghiahemanshu/code-skills install grounded-security-review
```

Upgrade an existing Codex install:

```bash
npx github:ghiahemanshu/code-skills install grounded-security-review --force
```

### Codex without npx

Clone the repo and copy only the Codex skill files:

```bash
git clone https://github.com/ghiahemanshu/code-skills.git
cd code-skills

CODEX_SKILLS_DIR="${CODEX_HOME:-$HOME/.codex}/skills"
mkdir -p "$CODEX_SKILLS_DIR/grounded-security-review"

cp grounded-security-review/SKILL.md "$CODEX_SKILLS_DIR/grounded-security-review/"
cp -R grounded-security-review/agents "$CODEX_SKILLS_DIR/grounded-security-review/"
cp -R grounded-security-review/references "$CODEX_SKILLS_DIR/grounded-security-review/"
```

Then invoke it in Codex:

```text
Use $grounded-security-review to perform a read-only, evidence-backed security review of this repository.
```

### Claude Code

Claude Code can use the same method as project guidance. Install it into the target project:

```bash
git clone https://github.com/ghiahemanshu/code-skills.git
cd /path/to/your/target-repo

mkdir -p .claude/skills/grounded-security-review
cp -R /path/to/code-skills/grounded-security-review/references .claude/skills/grounded-security-review/
cp /path/to/code-skills/grounded-security-review/AGENTS.md .claude/skills/grounded-security-review/AGENTS.md
```

Add this to the target repo's `CLAUDE.md`:

```markdown
## Grounded Security Review

When asked to perform a security review, security audit, vulnerability scan, auth/tenant-isolation review, dependency/security triage, or evidence-backed vulnerability verification, read and follow `.claude/skills/grounded-security-review/AGENTS.md`.
```

Then ask Claude Code:

```text
Run the grounded security review for this repo. Use the project guidance in CLAUDE.md and keep the run read-only.
```

For a global Claude Code setup, place the same files under `~/.claude/skills/grounded-security-review/` and add the same instruction block to your user-level Claude guidance if your setup uses one. Project-scoped install is recommended because security reviews depend on repo-specific ground truth.

### Any coding agent

This method is agent-neutral. If your agent does not support Codex skills or Claude project guidance, point it directly at:

```text
grounded-security-review/references/method.md
```

Use this starting instruction:

```text
Read grounded-security-review/references/method.md fully, then perform a read-only grounded security review of this repository. Capture repository/runtime ground truth first, fan out by attack dimension if native agents/subagents are available, verify findings through the three lenses, and apply the ordered deterministic resolver exactly.
```

## Quickstart

Use `references/method.md` as the canonical method. A capable AI coding agent should execute it natively: capture ground truth with its normal native repository search and read-only runtime tools, fan out to native isolated agents/subagents when available, verify through the three lenses, then apply the deterministic resolver.

For Codex, use the installable skill bundle. For Claude Code or generic agents, use `AGENTS.md` or point the agent directly at `references/method.md`.

## How to run it

| Mode | How | Parallelism |
|---|---|---|
| **Native agent fan-out** | The AI environment launches isolated finder/verifier agents using `references/method.md` | Parallel |
| **Codex skill** | Install the lean skill bundle and invoke `$grounded-security-review` | Native to Codex |
| **Single-context fallback** | The agent executes the phases sequentially from `references/method.md` | Sequential (correlated verifiers — see caveat) |

## Repo layout

```
SKILL.md                 # skill wrapper
agents/openai.yaml       # Codex UI metadata
references/method.md     # the canonical method (phases 0-9) — the heart of the repo
references/worked-example.md  # a fictional app run end-to-end
README.md                # public repo documentation
AGENTS.md                # generic-agent wrapper
schemas/                 # optional JSON Schemas for finding / verdict / resolution outputs
```

## ⚠️ Responsible use

- **Read-only.** The method never changes code, runs destructive commands, or prints secret values.
- **Don't publish your own live findings.** If you run this on your production app, the report contains a map of your *unpatched* vulnerabilities plus infra details. Fix first; share a sanitized retrospective later. Open-source the **method**, not your prod's holes.
- **Authorized targets only.** Run it on code you own or are authorized to assess.

## Caveat on "independent" verifiers

True lens independence requires isolated agent contexts. In **single-context sequential mode** (one chat/session), the same model sees its own prior reasoning, so the three votes are *correlated* — still useful, but weight the live-state lens highest and label results honestly.
