# Sijill Security Specification (Phase 0 TDD)

## 1. Data Invariants
- User profiles (`/users/{userId}`) NEVER store Google display names or emails and are strictly readable/writable only by `request.auth.uid == userId` with verified email.
- Private diary entries (`/users/{userId}/privateEntries/{entryId}`) require the parent `/users/{userId}` document to exist and are strictly locked to `request.auth.uid == userId`.
- Public posts (`/publicPosts/{postId}`) never contain name or email fields; only owners may edit or delete their posts, and initial `likes` / `commentsCount` must be `0`.
- Comments (`/publicPosts/{postId}/comments/{commentId}`) require parent post existence and atomically increment `commentsCount` on the parent post.
- Likes (`/publicPosts/{postId}/likes/{userId}`) are strictly keyed by `request.auth.uid` and atomically update parent `likes` by `+1` / `-1`.
- All timestamps (`createdAt`, `updatedAt`) strictly match `request.time`.

## 2. The Dirty Dozen Adversarial Payloads
1. **Cross-user profile read**: User B attempts `GET /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Profile list scraping**: User B attempts `LIST /users`. Expected: `PERMISSION_DENIED`.
3. **Ghost PII injection on profile**: User A creates `/users/userA` with extra field `email: "a@gmail.com"`. Expected: `PERMISSION_DENIED`.
4. **Unverified email write**: User A with `email_verified: false` attempts `CREATE /publicPosts/p1`. Expected: `PERMISSION_DENIED`.
5. **Cross-user diary read**: User B attempts `GET /users/userA/privateEntries/e1`. Expected: `PERMISSION_DENIED`.
6. **Orphaned diary entry**: User A attempts `CREATE /users/userA/privateEntries/e1` before `/users/userA` exists. Expected: `PERMISSION_DENIED`.
7. **ID poisoning**: User A attempts `CREATE /publicPosts/../../evil` or 200-char ID. Expected: `PERMISSION_DENIED`.
8. **Author spoofing**: User A attempts `CREATE /publicPosts/p1` with `authorId: "userB"`. Expected: `PERMISSION_DENIED`.
9. **Like count inflation**: User A creates `/publicPosts/p1` with `likes: 9999`. Expected: `PERMISSION_DENIED`.
10. **Fake client timestamp**: User A creates `/publicPosts/p1` with client-supplied past `createdAt`. Expected: `PERMISSION_DENIED`.
11. **Oversized image/array poisoning**: User A writes `imageIds` with 50 items or `avatarCustomDataUrl` > 120000 chars. Expected: `PERMISSION_DENIED`.
12. **Non-owner post deletion**: User B attempts `DELETE /publicPosts/userAPost`. Expected: `PERMISSION_DENIED`.
