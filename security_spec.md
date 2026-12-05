# Security Specification — Everest Live Firestore Rules

## 1. Data Invariants
1. **Default-Deny Safety Net**: Any unspecified path under `/databases/{database}/documents` is strictly denied (`allow read, write: if false`).
2. **Verified Admin Identity**: Administrative mutations (changing projection settings, creating/deleting albums, moderating or deleting media items, managing admin list) require an authenticated user whose email is verified (`request.auth.token.email_verified == true`) and either matches the bootstrapped owner email (`cramonmb@gmail.com`) or exists in `/admins/{uid}`.
3. **Referential Integrity**: Every `/items/{itemId}` created MUST reference an existing `/albums/{albumId}` via `exists(...)`.
4. **Moderation Enforcement**: Non-admin guests creating a `/items/{itemId}` can ONLY set `status == 'approved'` when `/config/projection.moderationMode == 'auto'`; when `moderationMode == 'manual'`, guests MUST set `status == 'pending'`. Guests cannot self-approve under manual moderation, cannot set `featured: true`, and must initialize `likes == 0`.
5. **Public Read Scoping**: Non-admin reads (`get` and `list`) on `/items/{itemId}` are strictly restricted to `resource.data.status == 'approved'`. Pending and rejected submissions are visible exclusively to verified admins.
6. **Strict Schema & Size Bounds**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string enforces explicit `.size()` limits synchronized with `firebase-blueprint.json`, and every `create`/`update` enforces `hasAll` / `hasOnly` or `affectedKeys().hasOnly(...)` to block ghost/shadow fields.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Item Create**: Guest creates `/items/i1` with extra field `isAdmin: true`.
2. **Moderation Bypass**: Guest creates `/items/i2` with `status: 'approved'` while `config/projection.moderationMode == 'manual'`.
3. **Orphan Album Reference**: Guest creates `/items/i3` referencing non-existent `albumId: 'fake-album'`.
4. **Oversized Author Payload**: Guest creates `/items/i4` with 500-char `author` (> 42 chars).
5. **Invalid Document ID Poisoning**: Creating `/items/bad$id..!` containing illegal characters.
6. **Unverified Admin Email Spoof**: User with `email: 'cramonmb@gmail.com'` and `email_verified: false` attempting `PATCH /config/projection`.
7. **Unauthorized Config Tampering**: Non-admin user changing `moderationMode` or `eventName` in `/config/projection`.
8. **Unauthorized Album Deletion**: Non-admin user attempting to delete `/albums/album-envivo`.
9. **Pending Item Scraping**: Non-admin querying `/items` without filtering `status == 'approved'` or reading a `pending` document.
10. **Like Count Inflation**: Non-admin updating `/items/i1` with `likes: 9999` (jumping by more than +1) or altering `message` during a like update.
11. **Disallowed Reaction Emoji**: Guest creating `/reactions/r1` with arbitrary script string instead of allowlisted emojis.
12. **Self-Assigned Admin Escalation**: Non-admin creating `/admins/{uid}` to grant themselves admin role.
