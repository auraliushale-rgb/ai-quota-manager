# Durable storage and transaction contract

The runtime helper is not production persistence. Map these logical records onto the target application's schema:

| Entity | Required fields |
|---|---|
| plans | tier, daily token cap, monthly token cap, configured duration, config version |
| entitlements / overrides | user/tenant, active tier, expires_at, nullable per-window cap overrides, explicit unlimited grant, actor/reason |
| quota state | owner, generation, daily end, monthly end, committed per-window totals, pending estimate, version |
| request ledger | globally unique logical request ID, owner, estimate, lease times, status, actual amount, generation, settled_at, failure reason |
| provider attempts | request ID, attempt ID, provider, actual model, normalized usage, status, latency, cost estimate, currency, rate version |
| admin audit | actor, target, permission, prior/current values, reason, timestamp |

Enforce uniqueness and ownership in database constraints. Restrict admin mutations and service-level procedures to authenticated trusted roles, not public SQL RPCs. If using a security-definer SQL function, revoke public execute, use a fixed search path and explicit object qualification. Verify user/tenant identity from the authenticated request before invoking it.

## Admission and settlement

1. In a short transaction, lock one owner quota row (or use serializable transactions, bounded retry with the same idempotency key). Load current entitlement, rotate expired windows logically, check stored request ID owner/fingerprint, and reserve only if both caps and platform budget permit. Store request, ceiling and lease. Commit before provider dispatch. A duplicate response must never authorize another dispatch; return current request state instead.
2. Send the request with capped provider output and a bounded timeout. Track each attempt and external correlation identifier. If provider supports idempotency, use it; never assume that repeated provider attempts are free.
3. In another short transaction, lock owner and request in the same ordering, verify owner/state/generation and settle actual usage once. Duplicate matching settlement returns recorded result; conflict is rejected and alerted. Start expired anchored windows on first positive settled charge. Write immutable charge and provider-attempt events without double counting.
4. An uncharged cancel releases the estimate and records terminal status. A provider timeout or lease expiry is ambiguous: retain pending state or an explicit conservative accounting amount until reconciliation confirms charge or no charge. The example chooses fail-closed one-active-reservation behavior, including expired slots.
5. Require an idempotent, authenticated reconciliation job or administrator procedure with evidence and audit. Do not grant quota merely because a lease elapsed. Treat storage or provider accounting unavailability as unavailable rather than unlimited.

For distributed integration, demonstrate with two actual database clients: simultaneous reserve, repeat finish, repeated cancel, request ID reused by a different user, provider success after lease expiry, concurrent admin override and in-flight settlement, upgrade reset and plan expiry. Assert no double charge, no cross-account access, and conservative denial when state cannot be read. Validate deployed permission grants; do not claim the in-memory tests exercise DB locks.
