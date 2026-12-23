# Provider accounting

Normalize provider responses before updating quota or estimating cost. A normalized record identifies provider, actual model, request and attempt ID, total input tokens, cached-input subset, output tokens, reasoning subset (when provider counts it within output), status, latency and raw usage schema version. Explain whether a model reports reasoning/output separately or inclusively. Use its documentation and observed response; do not universally add reasoning or cached tokens again.

For a known rate schedule in integer nano-currency units per million tokens:

cost = ceil(((input - cached) * inputRate + cached * cacheRate + output * outputRate) / 1000000)

The runtime returns BigInt. Serialize it as a decimal string or a checked database integer. Keep currency/rate version/date and provenance. Different currencies are not summed without explicit conversion. Billing can include prompt cache write fees, image/audio units, tool fees, tiers or taxes not covered by this helper; use the provider adapter for these.

A provider charge is different from a user token charge. If fallback uses two provider attempts, persist both costs even if one response is discarded; settle the logical user request only once under the defined product counting policy. Missing or invalid usage is unknown, not zero. Reconcile, conservatively reserve, and disclose estimate uncertainty; never invent usage or a billed amount.

Audit platform budget admission separately from per-user limits. Provider account cash balance and coupon status are not implied by a locally configured budget. No provider key or credential belongs in logs or browser responses. Model IDs and rate schedules are configuration, not hard-coded provider assumptions.
