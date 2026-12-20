/**
 * Security test specification verifying all Dirty Dozen attack payloads
 * against Firestore rules invariants. Run with @firebase/rules-unit-testing
 * when an emulator is available.
 */
export interface SecurityTestCase {
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  actorUid: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    name: '1. Self-star inflation to Guardian',
    collectionPath: 'users/userA',
    operation: 'update',
    actorUid: 'userA',
    payload: { totalStars: 10000, level: 'Guardian' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Self-assigned admin role on signup',
    collectionPath: 'users/userA',
    operation: 'create',
    actorUid: 'userA',
    payload: { uid: 'userA', role: 'admin', totalStars: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Shadow ghost field injection on user update',
    collectionPath: 'users/userA',
    operation: 'update',
    actorUid: 'userA',
    payload: { name: 'Alice', isVerifiedHost: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Cross-user PII read in users_private',
    collectionPath: 'users_private/userB',
    operation: 'get',
    actorUid: 'userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Unverified admin email spoof on partners write',
    collectionPath: 'partners/fake',
    operation: 'create',
    actorUid: 'spoofUser',
    payload: { name: 'Fake Partner', isActive: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Under-1000-star user reading or posting in Group Circle',
    collectionPath: 'circles/cant-sleep/messages/m1',
    operation: 'create',
    actorUid: 'newUser320Stars',
    payload: { senderId: 'newUser320Stars', text: 'Hello' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Muted user posting in Group Circle',
    collectionPath: 'circles/lonely-tonight/messages/m2',
    operation: 'create',
    actorUid: 'mutedUser1500Stars',
    payload: { senderId: 'mutedUser1500Stars', text: 'Bypass' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Non-deterministic Private Request ID bypass',
    collectionPath: 'private_requests/random_id_bypass',
    operation: 'create',
    actorUid: 'userA',
    payload: { senderId: 'userA', recipientId: 'userB', dateKey: '2026-12-16', status: 'pending' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Non-participant reading private chat message',
    collectionPath: 'private_chats/chatAB/messages/msg1',
    operation: 'get',
    actorUid: 'userC',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Self star award creation',
    collectionPath: 'star_awards/self_award',
    operation: 'create',
    actorUid: 'userA',
    payload: { fromUid: 'userA', toUid: 'userA', stars: 5 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized / invalid ID poisoning',
    collectionPath: 'reports/' + 'x'.repeat(300),
    operation: 'create',
    actorUid: 'userA',
    payload: { reporterId: 'userA', reason: 'test' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Client timestamp forgery on message create',
    collectionPath: 'private_chats/chatAB/messages/msg2',
    operation: 'create',
    actorUid: 'userA',
    payload: { senderId: 'userA', text: 'hi', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
];
