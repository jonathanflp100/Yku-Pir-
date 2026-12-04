# Security Specification — Ykuá Pirá (Phases 1–3)

## 1. Data Invariants
1. `users/{uid}`: Created by owner (`role == "investor"`, `status == "em_analise"`) or admin. Investors cannot edit `role`, `status`, or `uid`.
2. `settings/global`, `tanks/{id}`, `cycles/{id}`: Public read (`get`, `list`); write restricted to `isAdmin()`.
3. `cycles/{cycleId}/tanks/{tankId}`: Public read. Create/delete restricted to `isAdmin()`. Approved investors can increment `quotasReserved` inside a purchase transaction while `cycle.status == "captando"` and `quotasSold + quotasReserved <= quotaLimit`.
4. `reservations/{id}` & `holdings/{id}` & `termAcceptances/{userId_cycleId}`: Strict owner read/create isolation; confirmations and holding creation restricted strictly to `isAdmin()`.
5. `expenseCategories/{id}`: Signed-in read; admin-only write.
6. `expenses/{id}` & `sales/{id}`: Admin-only write; readable only by `isAdmin()` or investors with `request.auth.uid in resource.data.participantIds` (investors holding quotas in that cycle). Update/delete blocked once parent `cycle.status == "pago"`.
7. `biometrics/{id}` & `tankPosts/{id}`: Write restricted to `isAdminOrOperator()`; readable only by `isAdminOrOperator()` or investors with `request.auth.uid in resource.data.participantIds`.
8. `payouts/{id}`: Admin-only write; readable only by `isAdmin()` or investors with `request.auth.uid in resource.data.participantIds`.
9. `payouts/{id}/items/{userId}`: Admin-only write; investor reads ONLY their own item (`isOwner(userId)`).
10. `notifications/{userId}/items/{itemId}`: Owner reads/marks read (`affectedKeys().hasOnly(['read'])`); `isAdminOrOperator()` creates.
11. `storage.rules`: Receipts, invoices, and payout proofs under `receipts/{cycleId}`, `invoices/{cycleId}`, `payoutProofs/{cycleId}`, and `production/{cycleId}/...` are readable ONLY by `isAdminOrOperator()` or cycle quota holders (`participantIds`).

## 2. Phase 3 Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Cross-Cycle Finance Scrape (`expenses` / `sales`)**: Investor in `ciclo-1` tries to list `ciclo-2` expenses -> Denied by `request.auth.uid in resource.data.participantIds`.
2. **Edit/Delete Paid Cycle Expense (`expenses`)**: Admin tries to delete an expense after `cycle.status == "pago"` -> Denied by parent cycle status check.
3. **Investor Writing Payout (`payouts`)**: Investor tries to create a payout or payout item -> Denied by `isAdmin()`.
4. **Cross-Investor Payout Item Read (`payouts/*/items/{otherUid}`)**: Investor A reads Investor B's payout item -> Denied by `isOwner(userId)`.
5. **Investor Modifying Biometric/Post (`biometrics`, `tankPosts`)**: Investor tries to create/edit a tank post -> Denied by `isAdminOrOperator()`.
6. **Cross-User Notification Scrape (`notifications/{otherUid}/items`)**: User A reads or modifies User B's notifications -> Denied by `isOwner(userId)`.
7. **Notification Payload Tampering**: Owner tries to change notification `title` or `type` -> Denied by `affectedKeys().hasOnly(['read'])`.
8. **Storage Receipt Leak**: Unauthenticated user or non-participant reads `/receipts/ciclo-1/note.pdf` -> Denied by `isCycleParticipant(cycleId)`.
