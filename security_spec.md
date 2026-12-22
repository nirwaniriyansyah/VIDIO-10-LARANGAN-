# QM-GP Studio Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}/...` belongs solely to `userId` (`ownerId == userId == request.auth.uid`), with `request.auth.token.email_verified == true`.
2. **Immutable Identity & Creation Time**: `ownerId`, `projectId`/`programId`, and `createdAt` can never be changed on `update`.
3. **Server Timestamp Integrity**: `createdAt` must equal `request.time` on `create`, and `updatedAt` must equal `request.time` on both `create` and `update`.
4. **No Shadow Fields**: Every `create` validates exact required and allowed keys (`hasAll` + `hasOnly`), and every `update` validates `affectedKeys().hasOnly(...)`.
5. **Bounded Sizes (No Denial-of-Wallet / No Base64 Blobs)**: All strings enforce `.size()` limits, `scenes` and `logs` are capped at 30 items, and `records` is capped at the 6 AI Admin IDs.
6. **Verified Admin Override**: Bootstrapped administrator (`nirwaniriyansyah15@gmail.com`) is trusted only when `request.auth.token.email_verified == true`.
7. **Default Deny**: Every unmatched path (including `/test/connection`) denies all reads and writes.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated read** of `/users/u1/studioProjects/p1` (`request.auth == null`).
2. **Unverified email write** creating `/users/u1/studioProjects/p1` (`email_verified: false`).
3. **Identity spoofing on create**: `ownerId: "victim-uid"` when `request.auth.uid == "attacker-uid"`.
4. **Path/body ID mismatch**: document ID `"proj-a"` with payload `projectId: "proj-b"`.
5. **Shadow / ghost field injection**: adding `"isAdmin": true` on `create` or `update`.
6. **Client-forged timestamp**: setting `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
7. **Immutable field tampering**: modifying `ownerId` or `createdAt` during `update`.
8. **Cross-user `list` query**: listing `/users/victim-uid/studioProjects` as `"attacker-uid"`.
9. **Resource poisoning (oversized ID)**: `projectId` longer than 128 chars or containing spaces/symbols.
10. **Value poisoning (oversized string)**: `title` longer than 200 chars or `brief` longer than 4000 chars.
11. **Unbounded array attack**: `scenes` array with 31+ entries or `logs` array with 31+ entries.
12. **Invalid enum / type injection**: `selectedVoice: "Robot999"` or `approvedForRender: "true"` (string instead of bool).
