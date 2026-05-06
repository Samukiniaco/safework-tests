## Plan: Avisos polish + Google signup fix

### 1. Avisos – cleanup likes/comments/reposts when announcement is deleted
**Migration**: add `ON DELETE CASCADE` semantics via trigger (FKs not currently set). Create a `BEFORE DELETE` trigger on `announcements` that deletes related rows in `announcement_likes`, `announcement_comments`, `announcement_reposts`, and `notifications` (where `announcement_id = OLD.id`). Also covers expired announcements purged by `purge_expired_announcements`.

### 2. Avisos – Optimistic UI everywhere
**`AnnouncementsContext.tsx`**:
- `createAnnouncement`: insert local placeholder first (temp id), then reconcile with returned row.
- `deleteAnnouncement`: already optimistic — keep, but also remove from `byUser`.
- `toggleLike`: already optimistic — also rollback on error.
- `repostAnnouncement`: prepend optimistic entry; replace on success.
- `addComment`: return new comment object; expose for viewer to append locally instead of refetching.
- `deleteComment`: already optimistic via splice in viewer.

**`StoryViewer.tsx`**:
- After `addComment`, append the comment to local `comments` instead of `fetchComments` round-trip.
- Like button updates count from context (already reactive).

### 3. Avisos – Comments sheet behind viewer (z-index)
StoryViewer wrapper uses `z-[100]`. Radix `Sheet` renders in a portal at default z (50), so it appears **behind**. Fix by passing `className="z-[110]"` to `<SheetContent>` and the underlying overlay (use `SheetOverlay` with same z, or wrap in a portal container). Simpler: render the Sheet outside the fixed viewer div by mounting it always — already done — just bump z-index of overlay/content to `z-[110]`.

### 4. StoryRing – swap order of "Seu aviso" and "Novo"
In `StoryRing.tsx`, when user has stories, render the **"Seu aviso"** bubble first (already first), then **"Novo"** to add another — currently "Novo" appears AFTER "Seu aviso" already, but user wants the opposite reading: keep the "+" bubble (Novo) **after** existing stories list. Re-read user message: "inverta de lugar Seu aviso com o Novo" → place "Novo" **before** "Seu aviso". Update render order accordingly.

### 5. Avisos – Pause timer + video/gif support + require media
**StoryViewer.tsx**:
- Tap-to-pause already exists; ensure visual pause indicator and that progress freezes (use elapsed offset instead of resetting on resume).
- For video items, drive progress from `<video>` `currentTime/duration` instead of fixed 6s; pause/play follows `paused` state.
- Long-press on mobile = pause (optional — covered by tap toggle).

**`AnnouncementsContext` types**: add `'video'` to `AnnouncementMedia.type`.

**`CreateAnnouncement.tsx`**:
- Add "Vídeo/GIF" button (`accept="video/mp4,video/webm,image/gif"`).
- Validate: ≤10MB, video duration ≤60s (load via `<video>` metadata before upload).
- Require `media.length > 0` (block text-only). Update validation message.
- Upload to existing `announcement-media` bucket; store `type: 'video'` for videos, `'image'` for gifs (rendered as `<img>`).

### 6. Bugs – Notifications for new types
Verify triggers exist (they do per DB state) and are attached. Plan:
- Run a check via `supabase--read_query` to confirm triggers `trg_notify_announcement_*` and `trg_notify_following_post` are bound to their tables. If missing, create them in a migration.

### 7. Bug – Google signup flow
**Goal**: Remove `/complete-profile`. After Google OAuth, redirect to `/register` with email pre-filled and locked; allow direct sign-in (no extra verification step).

**Changes**:
- `AuthContext.loginWithGoogle`: change `redirect_uri` to `${origin}/register?oauth=1`.
- `Register.tsx`: on mount, if user is authenticated AND profile.onboarding_completed is false → render the multi-step register, locking the email field to `user.email`. Skip account-creation step (step 1 password) when already signed-in via Google; jump to "Profile Type" step. On finish, call `updateProfile` instead of `signUp`.
- `Feed.tsx`: replace `navigate('/complete-profile')` with `navigate('/register')`.
- `App.tsx`: remove `/complete-profile` route and `CompleteProfile` import. Delete `src/pages/CompleteProfile.tsx`.

### Technical details
- Migration file: triggers + cascade cleanup function.
- No new buckets needed.
- Keep all changes within existing Cloud quotas (no new realtime tables).

### Files to change
- `supabase/migrations/<new>.sql` (cascade trigger, verify notification triggers)
- `src/contexts/AnnouncementsContext.tsx`
- `src/components/StoryViewer.tsx`
- `src/components/StoryRing.tsx`
- `src/components/CreateAnnouncement.tsx`
- `src/contexts/AuthContext.tsx`
- `src/pages/Register.tsx`
- `src/pages/Feed.tsx`
- `src/App.tsx`
- delete `src/pages/CompleteProfile.tsx`
