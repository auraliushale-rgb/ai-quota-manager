# AI Quota Manager

[English](README.md) | [简体中文](README.zh-CN.md)

A reusable **Agent Skill and dependency-free Node.js reference package** for designing token entitlements, usage accounting and administrative quota controls for AI applications. The application supplies its own users, plans, model adapters and database. The package contains no production credentials, pricing, endpoints or user data.

## Capabilities

- Independently configurable daily and monthly quota cycles: the first positive settled charge starts each cycle; defaults are 24 and 720 hours. These are elapsed-time windows, not calendar periods or a sliding sum.
- Idempotent reserve → settle / cancel lifecycle; one outstanding reservation per user in the reference implementation.
- User-plan entitlements, account overrides, explicit unlimited grants, reset/upgrade semantics and provider/model-independent token budgets.
- Integer provider cost estimation with cached-input accounting; separate usage telemetry and actual provider billing.

## Install the skill

From the target project's root:

```bash
git clone https://github.com/auraliushale-rgb/ai-quota-manager.git
mkdir -p .agents/skills
cp -R ai-quota-manager/ai-quota-manager .agents/skills/
```

For user-wide installation, copy the **inner** folder containing SKILL.md into `~/.agents/skills/`. Invoke `$ai-quota-manager` in Codex or import the skill folder into another compatible coding assistant.

## Use the reference runtime

Requires Node.js 20 or newer.

```bash
npm install github:auraliushale-rgb/ai-quota-manager
```

```js
const { QuotaLedger, estimateCost } = require('ai-quota-manager');
const ledger = new QuotaLedger({
  plans: {
    free: { daily: 1000, monthly: 10000 },
    plus: { daily: 4000, monthly: 25000 },
    pro: { daily: 12000, monthly: 75000 }
  }
});
ledger.setAccount('example-user', { tier: 'free' });
ledger.reserve('example-user', 'request-001', 500);
ledger.settle('example-user', 'request-001', 240);
console.log(ledger.status('example-user'));
```

All numbers above are synthetic examples, not real plan values. A reserve admission binds a request identifier to its user and estimated token ceiling. Only a new reservation with `admitted: true` may trigger a provider call; duplicates are not admitted. Settlement records actual usage once, even after an expired lease. Cancel only when you have confirmed there was no provider charge.

Use `estimateCost` with provider-normalized usage (cached input is a subset of total input; reasoning, when counted in output, is a subset of output) and caller-supplied integer nano-currency-per-million prices. The result is a BigInt estimate in nano-currency units, not an invoice or provider balance. Keep currency, provider and rate-version metadata with the estimate.

## Production integration

The reference ledger is intentionally **in-memory and single-process**; it must not be used as the sole production quota gate. Real deployments need persistent transactional state, immutable accounting, server-side authorization, unique request identifiers, reservation reconciliation, configured limits and trustworthy provider telemetry.

See [the skill](ai-quota-manager/SKILL.md), [quota semantics](ai-quota-manager/references/quota-semantics.md), [persistence contract](ai-quota-manager/references/persistence.md) and [provider usage and pricing](ai-quota-manager/references/provider-accounting.md). A request with an ambiguous provider result remains pending reconciliation rather than freeing allowance unsafely.

## Tests

```bash
npm test
```

The tests use only synthetic identities, times and prices. They exercise independent cycle expiration, reserve/settle/cancel, repeated request IDs, expired reservations, account overrides, upgrade resets and pricing. They do not establish distributed database concurrency safety; test that separately with concurrent integration requests.

## License

[MIT](LICENSE). All provider integrations and application-specific policy decisions remain the responsibility of the integrating application.
