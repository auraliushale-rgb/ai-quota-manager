---
name: ai-quota-manager
description: Design, implement, review or test AI token quota management, including independent quota cycles, reservations, idempotent settlement, plan overrides, upgrade resets and provider-specific cost telemetry.
---

# AI Quota Manager

Use when adding or repairing AI usage limits. Start from the target application's existing authentication, billing entitlement store, provider response format and durable database. Keep user-facing token quotas distinct from provider spend/cash balances.

## Workflow

1. Establish exact semantics: cap unit, tier eligibility/expiry, window duration and whether elapsed-time cycles, sliding windows or calendar buckets are intended. Read [quota semantics](references/quota-semantics.md). Do not silently reinterpret an existing rolling or calendar contract.
2. Define authoritative user and tenant scope from server-side identity. Load plan and account overrides; treat zero as blocked, null override as inherited, and unlimited as explicit permission. Do not derive entitlement from client-supplied plan names.
3. Before dispatch, reserve an upper-bound token estimate behind a per-user transaction. Persist request ID and reservation state. Apply both daily and monthly remaining balances and separate platform budget limits. Never keep a database transaction open across an external call.
4. Normalize actual provider usage, settle idempotently, or cancel only on confirmed absence of usage. On timeout reconcile against provider records; expired lease is not proof of zero consumption. Read [persistence contract](references/persistence.md) and [provider accounting](references/provider-accounting.md).
5. Expose status from committed database state: remaining amount, active window end, pending usage, tier and blocked/unlimited state. Implement auditable admin override/reset/refill without deleting historical events; authorize every mutation.
6. Test known boundary times, cap exhaustion, concurrent admission, duplicate settlement, expired lease, provider fallback/retry, usage unknown and upgrade/downgrade. Use synthetic data; never test on real users without approval.

## Reference implementation

[assets/quota-ledger.cjs](assets/quota-ledger.cjs) implements a deterministic, dependency-free single-process ledger with first-charge-anchored cycles, request lifecycle and integer cost estimates. Run the repository's `npm test` or `node --test assets/quota-ledger.test.cjs` from this skill root. Use it for reasoning and synthetic tests, not as a distributed production enforcement service.

## Output

Deliver implementation and migrations suitable to the target stack, verified tests, failure/reconciliation paths and a short explanation of contract semantics. Do not state that quotas, invoices or privileged actions are protected before end-to-end integration tests prove it.
