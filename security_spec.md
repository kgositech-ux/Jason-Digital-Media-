# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`users`, `users_public`, `leads`, `orders`, `chatThreads`) must bind its ownership field (`uid`, `ownerId`, or `userId`) to `request.auth.uid` on creation and keep it immutable on update.
2. **Verified Email Mandate**: All authenticated reads of PII and all writes require `request.auth.token.email_verified == true`.
3. **Admin Designation**: Admin privileges are strictly verified server-side for `howardmagan33@gmail.com`, `servicewebsites6@gmail.com` (runtime owner), or explicit `/admins/{uid}` records—never via client-supplied `role` fields on user profiles.
4. **PII Isolation**: User emails, phone numbers, and lead contact details are never exposed to unauthenticated or non-owner/non-admin users.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on creation and remain immutable; `updatedAt` must equal `request.time` on update.
6. **Master Gate on Subcollections**: Chat messages under `/chatThreads/{threadId}/messages/{messageId}` require parent `/chatThreads/{threadId}` to exist and belong to `request.auth.uid` or be accessed by an admin.
7. **Strict Schema Keys & Bounds**: Every write validates exact required/allowed key sets via `hasAll` / `hasOnly` and bounds every string, number, enum, and array size.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Lead**: `{ name: "Alex", phone: "555-0100", email: "a@b.com", socialPlatform: "Instagram", status: "New", ownerId: "<uid>", isAdmin: true, createdAt: <time>, updatedAt: <time> }` -> Denied by `hasOnly`.
2. **Unverified Email Admin Spoof**: Token with `email: "howardmagan33@gmail.com"` and `email_verified: false` -> Denied by `isVerifiedUser()`.
3. **Identity Spoofing on Lead Create**: Signed-in user sets `ownerId: "victim-uid"` -> Denied by `incoming().ownerId == request.auth.uid`.
4. **ID Poisoning**: Document ID > 128 chars or containing invalid symbols (`../../admins/me`) -> Denied by `isValidId()`.
5. **PII Scraping on Leads List**: Non-admin user calls `list` on `/leads` without `where('ownerId', '==', uid)` -> Denied by `resource.data.ownerId == request.auth.uid`.
6. **PII Get Leak on Users**: Authenticated User A attempts `get(/users/UserB)` -> Denied by `isOwner(userId) || isAdmin()`.
7. **Self-Privilege Escalation**: Non-admin writes `/admins/<myUid>` -> Denied by `isAdmin()`.
8. **Invalid Enum on Lead Status**: `{ ..., status: "Hacked" }` -> Denied by enum allowlist.
9. **Timestamp Backdating**: Client supplies arbitrary timestamp instead of `serverTimestamp()` -> Denied by `request.time`.
10. **Immortal Field Mutation**: User updates `ownerId` or `createdAt` on an existing lead -> Denied by `affectedKeys().hasOnly(...)` and immutability checks.
11. **Unbounded Array / Payload Exhaustion**: Product `highlights` with 50 items or 100KB `notes` -> Denied by `.size()` bounds.
12. **Orphaned Chat Message Injection**: User A posts message into User B's `/chatThreads/B_thread/messages/msg1` -> Denied by parent `get()` Master Gate.
