# Security Specification — Pagostore Timed Access & Query History

## Data Invariants
1. A regular user can only read (`get`) their own `/users/{uid}` document and list/get their own `/users/{uid}/queries`.
2. Only verified admins (`arma10q@gmail.com`, `diasmejo@gmail.com`, or `/admins/{uid}`) can list all users, activate/deactivate accounts, extend `expiresAtMs`, change `role`, or view/delete another user's query history.
3. Regular users cannot self-assign `role: "admin"`, `active: true`, or any non-zero `expiresAtMs` during profile creation or update.
4. Query history documents (`/users/{uid}/queries/{queryId}`) are strictly append-only (updates rejected for everyone) and require an active non-expired account (or admin) when created.
5. All timestamps (`createdAt`, `updatedAt`) must match `request.time`.
6. Every string field enforces strict length limits and IDs enforce `^[a-zA-Z0-9_\-]+$`.
7. No shadow/ghost fields are allowed (`keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update).

## Dirty Dozen Payloads (Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`.
2. Regular user `u1` listing `/users`.
3. Regular user `u1` reading `/users/u2`.
4. Regular user `u1` creating `/users/u1` with `role: "admin"`.
5. Regular user `u1` creating `/users/u1` with `active: true` or `expiresAtMs: 9999999999999`.
6. Regular user `u1` updating `/users/u1` to set `expiresAtMs` or `active: true`.
7. Regular user `u1` adding shadow field `isSuper: true` on create/update.
8. Regular user `u1` creating a profile with unverified email (`email_verified: false`).
9. Regular user `u1` reading `/users/u2/queries/q1`.
10. Regular user `u1` updating an existing query document `/users/u1/queries/q1`.
11. Regular user `u1` creating `/users/u1/queries/q1` with `playerId: "invalid-letters"` or 1MB nickname.
12. Regular user `u1` writing `/admins/u1`.
