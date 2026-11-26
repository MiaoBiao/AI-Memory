# Billing Module Memory

> 适用范围：仅记录本模块的稳定设计、接口边界与长期避坑结论；当前分支进度与任务交接保存在项目自身仓库中。
> 最后核对：2026-01-15

## 模块职责与边界 / Responsibilities & Boundaries

- Manages subscription plans, seat entitlements, invoices, and webhook reconciliation.
- Relies on `auth` for verified `orgId` and admin role checks before plan mutations.

## 关键设计决策 / Key Design Decisions

- Webhook handlers persist raw event IDs with a unique constraint before applying state transitions to guarantee idempotency.
- Seat downgrades take effect at the end of the current billing period rather than revoking active users immediately.

## 依赖与对外约定 / Dependencies & Contracts

- Exposes `getOrgEntitlements(orgId)` consumed by feature gates across modules.

## 已知坑点 / Known Pitfalls

- Stripe webhook signature verification requires the raw unparsed request body; do not attach JSON body parsers ahead of the webhook route.
