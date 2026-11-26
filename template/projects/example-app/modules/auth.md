# Authentication Module Memory

> 适用范围：仅记录本模块的稳定设计、接口边界与长期避坑结论；当前分支进度与任务交接保存在项目自身仓库中。
> 最后核对：2026-01-15

## 模块职责与边界 / Responsibilities & Boundaries

- Owns user sign-in, short-lived JWT access tokens, rotating refresh tokens, and organization role claims.
- Does not evaluate plan quotas or billing entitlements (delegated to `billing`).

## 关键设计决策 / Key Design Decisions

- Access tokens expire in 15 minutes; refresh tokens rotate on every use and revoke the token family on reuse detection.
- Organization membership changes invalidate cached role snapshots in Redis immediately.

## 依赖与对外约定 / Dependencies & Contracts

- Exposes `AuthContext { accountId, orgId, roles }` to downstream handlers and `billing` entitlement checks.

## 已知坑点 / Known Pitfalls

- Never fall back to anonymous access when an invalid `Authorization` header is present; always return `401`.
