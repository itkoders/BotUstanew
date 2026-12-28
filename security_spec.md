# BotUsta Security Specification (Phase 0 — Payload-First TDD)

## 1. Data Invariants

1. **Default Deny**: Every unmatched path is denied for both read and write.
2. **Verified Identity Only**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict PII Isolation (`/users/{userId}`)**: A user profile contains `email` and `photoURL`. Only the exact owner (`request.auth.uid == userId`) can `get` or `write` it. Blanket `list` is denied.
4. **No Self-Upgrade**: New user profiles must have `plan == 'free'`, and `plan`, `uid`, `email`, and `createdAt` are immutable on update.
5. **Owner-Scoped Bots (`/bots/{botId}`)**: Every bot is strictly owned by `ownerId == request.auth.uid`. `list` queries must enforce `resource.data.ownerId == request.auth.uid`.
6. **Master Gate on Subcollections**: `/bots/{botId}/items`, `/bots/{botId}/orders`, and `/bots/{botId}/broadcasts` verify parent bot existence and ownership via `get(/databases/$(database)/documents/bots/$(botId)).data.ownerId == request.auth.uid`, and bind `botId` and `ownerId` immutably.
7. **No Secret Storage**: `payments` and `settings` maps enforce strict `keys().hasOnly(...)` allowlists excluding `botToken`, `secretKey`, `apiKey`, and `password`.
8. **Bounded Arrays & Strings**: `nodes <= 25`, `commands <= 15`, `triggers <= 25`, `providers <= 8`, `forceSubChannels <= 5`, `promoCodes <= 20`, `adminIds <= 10`. Every string checks `.size()`.
9. **Path Variable Hardening**: Single-document operations (`get`, `create`, `update`, `delete`) verify `isValidId(id)` matching `^[a-zA-Z0-9_\-]+$` (`size() <= 128`). `list` operations omit `isValidId`.
10. **Terminal State Locking**: Orders with `status == 'completed'` or `status == 'cancelled'` cannot be modified afterward.
11. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on update; `createdAt` is immutable.
12. **Action-Based Updates**: Every `allow update` starts with `isValid[Entity](incoming())` and restricts `affectedKeys().hasOnly(...)` to explicit action branches.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Identity Spoofing on Bot Create**: Authenticated as `alice`, `create /bots/bot_1` with `{ ownerId: "bob", ... }`.
2. **Self-Assigned Pro Plan**: Authenticated as `alice`, `create /users/alice` with `{ uid: "alice", plan: "pro", ... }`.
3. **Plan Escalation on Update**: Authenticated as `alice`, `update /users/alice` with `{ plan: "business", updatedAt: serverTimestamp() }`.
4. **Shadow Secret Field in Bot Settings**: `update /bots/bot_1` with `{ settings: { ..., botToken: "123:SECRET" } }`.
5. **Unverified Email Write**: Authenticated with `email_verified: false`, `create /bots/bot_2`.
6. **PII Cross-User Read**: Authenticated as `bob`, `get /users/alice`.
7. **Unscoped List Scraping**: Authenticated as `bob`, `list /bots` without `where('ownerId', '==', 'bob')`.
8. **Orphaned Subcollection Write**: `create /bots/nonexistent_bot/items/itm_1` with `{ botId: "nonexistent_bot", ownerId: "alice", ... }`.
9. **Cross-Tenant Subcollection Hijack**: Authenticated as `bob`, `create /bots/alice_bot/orders/ord_1` with `{ ownerId: "bob", botId: "alice_bot", ... }`.
10. **Terminal Order Reopen**: Authenticated as `alice`, `update /bots/alice_bot/orders/completed_ord` changing `status` from `'completed'` to `'new'`.
11. **Client-Forged Timestamp**: `create /bots/bot_3` with `{ createdAt: new Date("2020-01-01"), ... }`.
12. **Oversized Poisoned Array / ID**: `create /bots/../../evil$$id` or `nodes` containing 26 elements.
