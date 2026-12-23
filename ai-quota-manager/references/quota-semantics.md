# Quota semantics

Confirm the product contract before changing quota logic. Three common contracts differ: calendar buckets reset at a specified timezone boundary; sliding windows retain charges from the preceding duration; first-charge-anchored cycles assign an expiry to a set of charges from the first positive settlement.

The example uses independent anchored cycles, 24h and 720h by default. Both must pass. A successful reservation by itself does not start either cycle. At time t equal to an expiry, that cycle is exhausted in time (not in amount) and the next positive settlement starts a new cycle; the other active cycle is unchanged. Use UTC epoch milliseconds and explicit durations. A 720-hour cycle is not a calendar month.

Resolve limits from active trusted plan + user overrides, not front-end labels. Explicit zero means deny; explicit unlimited bypasses quota checks but never skips accounting. Plan expiration falls back to the configured default; the host app is responsible for resolving active entitlement.

Reserve the maximum budgeted input/output usage before provider dispatch. If actual usage exceeds the reservation, charge it honestly, show overrun and prevent subsequent admission until allowance permits. Never discard legitimate usage. Request-level quota counts must be settled once even if a provider retries or model fallback happens; decide explicitly which provider-attempt token totals count against user allowance.

Do not reset historical provider telemetry when clearing current allowance. On upgrade, if product policy grants refill, atomically expire both old quota windows under the same user lock used for settlement. A renewal, downgrade or identical tier update should not inadvertently refill. Prevent stale in-flight settlements crossing resets by waiting, canceling only known uncharged work, or applying a documented generation/fencing rule. Preserve audit attribution, event time and reason. Global resets should not require deleting history: a generation/cutoff can invalidate active allowance windows without erasing accounting.

Show null remaining for unlimited and null expiry before first charge. A zero cap has zero remaining. Do not compute percentages by division by zero. A positive balance may still be temporarily blocked by reserved usage or concurrency constraints.
