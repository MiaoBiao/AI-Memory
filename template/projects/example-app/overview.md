# example-app Overview / 项目概览

> Fictional sample project demonstrating how to structure cross-module conventions and related-module edges in AIMemory.

## Architecture & Tech Stack / 整体架构与技术栈

- **API Service**: TypeScript / Node.js + PostgreSQL + Redis.
- **Worker Service**: Background webhook and billing reconciliation jobs.

## Cross-Module Conventions / 跨模块公共约定

- **Identifiers**: External IDs are opaque strings (`usr_...`, `inv_...`); never expose auto-increment primary keys externally.
- **Idempotency**: All mutating payment/webhook endpoints require an `Idempotency-Key` header.
- **Testing**: Run targeted unit + repository tests before handoff; never connect tests to staging/production databases.

## Module Index / 模块索引

| Module / 模块名 | Memory File / 记忆文件 | Responsibility / 职责简述 | Related Modules / 关联模块 |
| :--- | :--- | :--- | :--- |
| Authentication | [auth.md](modules/auth.md) | Session tokens, RBAC claims, and API key verification | `billing.md` |
| Billing | [billing.md](modules/billing.md) | Subscriptions, invoices, and Stripe webhook processing | `auth.md` |
