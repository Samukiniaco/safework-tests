import { get, set, del } from 'idb-keyval';

const KEY = (userId: string) => `hw_notifications_v1_${userId}`;
const MAX = 200;

export interface CachedNotification {
  id: string;
  type: 'like' | 'comment' | 'repost' | 'follow'
    | 'announcement_like' | 'announcement_comment' | 'announcement_repost'
    | 'post_from_following';
  actor_id: string;
  actorName: string;
  actorAvatar: string;
  post_id: string | null;
  comment_id: string | null;
  announcement_id?: string | null;
  read: boolean;
  created_at: string;
  message: string;
}

export const loadCache = async (userId: string): Promise<CachedNotification[]> => {
  try {
    const data = await get<CachedNotification[]>(KEY(userId));
    return Array.isArray(data) ? data : [];
  } catch {
    try {
      const raw = localStorage.getItem(KEY(userId));
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }
};

export const saveCache = async (userId: string, list: CachedNotification[]) => {
  // Keep only most recent MAX, prefer read ones to be archived
  const trimmed = list.slice(0, MAX);
  try {
    await set(KEY(userId), trimmed);
  } catch {
    try { localStorage.setItem(KEY(userId), JSON.stringify(trimmed)); } catch { /* ignore */ }
  }
};

export const clearCache = async (userId: string) => {
  try { await del(KEY(userId)); } catch { /* ignore */ }
  try { localStorage.removeItem(KEY(userId)); } catch { /* ignore */ }
};

/** Merge cloud + cache, dedupe by id, sort newest first. */
export const mergeNotifications = (
  cloud: CachedNotification[],
  cache: CachedNotification[],
): CachedNotification[] => {
  const map = new Map<string, CachedNotification>();
  for (const n of cache) map.set(n.id, n);
  for (const n of cloud) map.set(n.id, n); // cloud wins on conflict
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
};