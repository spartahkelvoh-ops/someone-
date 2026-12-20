# SOMEONE — Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Integrity**: No user may create or modify a profile, message, request, report, SOS alert, or star award on behalf of another `uid`.
2. **PII Isolation**: Emails, phone numbers, and Reward Account payout destinations are stored exclusively in `/users_private/{userId}` and `/partner_inquiries/{inquiryId}`, readable only by the owner or verified Admin.
3. **Star & Level Integrity**: A user cannot increment their own `totalStars`, `totalHugs`, or `level`. Stars can only be awarded by *another* verified user (`1..5` stars per award) with deterministic deduplication in `/star_awards/{awardId}` and synchronous level recalculation matching exact thresholds (`0-499`, `500-999`, `1000-3499`, `3500-9999`, `10000+`).
4. **Group Circle Gating**: Users with `< 1000` stars (unless Admin) cannot read or write messages in `/circles/{circleId}/messages`. Muted or banned users cannot post messages.
5. **Once-Per-Day Private Request**: `/private_requests/{requestId}` requires deterministic ID `{senderId}_{recipientId}_{YYYY-MM-DD}`, enforcing 1 request per recipient per day at the database boundary.
6. **Master Gate & Terminal State Locking**: Private chat messages and WebRTC signals require parent `/private_chats/{chatId}` membership. Ended chats (`status == 'ended'`), resolved reports/SOS alerts, and accepted/declined private requests cannot be mutated back by regular users.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Star Inflation**: User updates own `/users/{uid}` with `totalStars: 10000, level: 'Guardian'`.
2. **Role Escalation on Create**: New user creates `/users/{uid}` with `role: 'admin'`.
3. **Shadow Ghost Field**: User includes `isVerifiedByAdmin: true` in `/users/{uid}` update.
4. **PII Snooping**: User A attempts `get` on `/users_private/{userB}`.
5. **Unverified Email Admin Spoof**: Token has `email: 'spartahkelvoh@gmail.com'` with `email_verified: false`.
6. **Under-1000-Star Circle Intrusion**: User with `320` stars attempts to create or list `/circles/cant-sleep/messages`.
7. **Muted User Bypass**: Muted user (`isMuted: true`) attempts to post in `/circles/lonely-tonight/messages`.
8. **Duplicate Private Request Same Day**: User attempts to overwrite or create a second request with non-matching `{senderId}_{recipientId}_{dateKey}` ID.
9. **Private Chat Eavesdropping**: User C (not `userAId` or `userBId`) reads `/private_chats/{chatId}/messages/{msgId}`.
10. **Self-Awarding Stars**: User creates `/star_awards/hack` with `fromUid == toUid`.
11. **Oversized ID Poisoning**: Client writes document with 500-char ID or invalid characters (`../../admin`).
12. **Client Timestamp Forgery**: Client sends `createdAt` in the past/future instead of `request.time`.
