# Security Specification & Dirty Dozen Audit

## 1. Data Invariants
1. **Owner-Bound Profiles & PII Isolation**: Public profiles (`/users/{userId}`) contain zero PII (`phone`, `email`, `address`). Private contact details (`/users/{userId}/private/contact`) are strictly readable and writable only by `request.auth.uid == userId`.
2. **Farmer-Owned Produce Listings**: Only an authenticated, verified user matching `farmerId == request.auth.uid` can create, update, or delete a produce listing. Unauthenticated or non-owner reads are restricted strictly to `status == 'active'` listings.
3. **Participant-Only Order Visibility & Tiered Transitions**: Orders (`/orders/{orderId}`) are readable only by `buyerId == request.auth.uid` or `farmerId == request.auth.uid`. Buyers cannot forge `farmerId` updates or force status to `'packed'`/`'in_transit'`. Farmers cannot alter `buyerId`, `totalAmount`, or `items`. Once an order reaches a terminal state (`'delivered'` or `'cancelled'`), no further updates are permitted.
4. **Master Gate Order Messaging**: Delivery coordination messages (`/orders/{orderId}/messages/{messageId}`) require fetching the parent order document via `get()` and verifying `request.auth.uid == order.buyerId || request.auth.uid == order.farmerId`.
5. **Strict Server Timestamps & Volumetric Bounds**: All `createdAt` and `updatedAt` timestamps must equal `request.time`. All strings, arrays (`items` max 10), and document IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars) are bounded.
6. **Owner-Scoped Support Inquiries**: Support tickets (`/supportInquiries/{inquiryId}`) contain contact info (`contactChannel`) and are strictly readable (`get`/`list`) only by `userId == request.auth.uid`, created only with `status == 'open'`.
7. **Atomic Stock Decrement & Handover PIN Integrity**: Non-farmer decrements of `listings.availableQty` must execute atomically in a batch alongside a brand-new `pending` order (`lastOrderId`) via `!exists()` + `getAfter()`. Plaintext 4-digit delivery handover PINs live strictly in `/orders/{orderId}/buyerSecrets/{secretId}` (buyer-only read) while `/orders/{orderId}` stores only a SHA-256 `handoverPinHash` verified when a farmer marks delivery complete.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Listing**: Creating a listing with extra field `isFeatured: true` -> Rejected by `hasOnly(...)`.
2. **Identity Spoofing on Listing**: Creating a listing with `farmerId: "victim_uid"` while signed in as `"attacker_uid"` -> Rejected by `data.farmerId == request.auth.uid`.
3. **PII Leak Attempt**: Signed-in user B attempting `get(/users/userA/private/contact)` -> Rejected by `isOwner(userId)`.
4. **Blanket Order List Scrape**: Signed-in user querying `/orders` without scoping to their own `buyerId` or `farmerId` -> Rejected by `allow list` evaluating `resource.data`.
5. **Buyer Status Escalation**: Buyer updating `/orders/{orderId}` with `{ status: "in_transit", updatedAt: request.time }` -> Rejected by tiered update rules.
6. **Price Tampering on Order Update**: Farmer updating `/orders/{orderId}` with `{ totalAmount: 999999, updatedAt: request.time }` -> Rejected by `affectedKeys().hasOnly(...)`.
7. **Post-Delivery Mutation**: Updating an order whose existing `status == 'delivered'` -> Rejected by terminal state lock.
8. **Timestamp Forgery**: Creating an order with client-forged `createdAt` != `request.time` -> Rejected by temporal integrity rule.
9. **ID Poisoning**: Creating a document at `/listings/abc$$bad_id_1500_chars...` -> Rejected by `isValidId()`.
10. **Cross-Order Message Injection**: User C posting to `/orders/{orderAB}/messages/{msgId}` when C is neither `buyerId` nor `farmerId` -> Rejected by Master Gate `get()`.
11. **Standalone Stock-Drain Attack**: Attacker attempting to decrement `listings.availableQty` without atomically creating a valid new `pending` order -> Rejected by `getAfter()` + `!exists()`.
12. **Farmer Fake Delivery / PIN Read**: Farmer reading `/orders/{orderId}/buyerSecrets/pin` or marking `status: 'delivered'` without the buyer's matching 4-digit handover PIN -> Rejected by buyer-only secret gate and `hashing.sha256` verification.
