# Security Spec - Bojong Sporting Club Kasir Tiket

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` and its subcollections (`assets`, `tickets`, `counters`, `transactions`) belongs strictly to `userId` and must carry `ownerId == request.auth.uid`.
2. **Verified Accounts Only**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Audit Fields**: `ownerId` and `createdAt` can never change on update. `receiptNo`, `dateKey`, `items`, `totalQty`, `subtotal`, `discount`, `total`, `paymentMethod`, `amountPaid`, `changeAmount`, `cashierName`, and `note` are immutable after a transaction is created.
4. **Atomic Daily Counter**: Creating a transaction requires the daily counter document `/users/{userId}/counters/{dateKey}` to exist after the transaction write (`existsAfter`), and updating a counter only allows incrementing `lastSeq` by exactly 1.
5. **Terminal State Locking**: Once a transaction `status` becomes `'void'`, no subsequent update is permitted.
6. **Financial Consistency**: `total == subtotal - discount`, `amountPaid >= total`, and `changeAmount == amountPaid - total`.
7. **Bounded Arrays & Strings**: Every string has an explicit `.size()` limit, and `items` is strictly bounded to `1..20` entries with validated first-element shape.
8. **Zero Shadow Fields**: `hasAll` + `hasOnly` enforced on `create`, `affectedKeys().hasOnly(...)` enforced on `update`.
9. **Isolated Safe Logo Asset**: Custom club logo lives at `/users/{userId}/assets/logo` (separate from settings), restricted to `data:image/(jpeg|png|webp);base64,...` within `30..160000` bytes and `updatedAt == request.time`, with owner-only delete to restore the default logo.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read/write**: Writing to `/users/u1/transactions/tx1` with `auth == null`.
2. **Cross-user access**: User `u2` reading or listing `/users/u1/transactions`.
3. **Identity spoofing on create**: User `u1` creating a ticket with `ownerId: "u2"`.
4. **Unverified email write**: User `u1` with `email_verified: false` creating a ticket.
5. **Shadow / ghost field injection**: Creating `ClubSettings` with extra field `isAdmin: true`.
6. **Oversized string poisoning**: Creating a ticket with `name` of 500 characters (`> 60`).
7. **Invalid document ID poisoning**: Creating `/users/u1/tickets/bad$id!` failing `^[a-zA-Z0-9_\-]+$`.
8. **Negative price / discount tampering**: Creating a transaction with `total: -5000` or `discount: 999999`.
9. **Math mismatch**: Creating a transaction with `subtotal: 30000, discount: 0, total: 1000`.
10. **Unbounded array**: Creating a transaction with 21 items (`> 20`) or empty items `[]`.
11. **Re-opening a voided receipt**: Updating a transaction where existing `status == 'void'` back to `status: 'paid'`.
12. **Client timestamp forgery**: Creating a ticket with a fake past `createdAt` not matching `request.time`.
