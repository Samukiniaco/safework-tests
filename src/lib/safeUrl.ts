export const normalizeUrl = (raw: string): string => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
};

export const isValidHttpUrl = (raw: string): boolean => {
  try {
    const u = new URL(normalizeUrl(raw));
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
};

export const faviconUrl = (raw: string): string => {
  try {
    const u = new URL(normalizeUrl(raw));
    return `https://www.google.com/s2/favicons?domain=${u.hostname}&sz=32`;
  } catch {
    return '';
  }
};

export const hostnameOf = (raw: string): string => {
  try {
    return new URL(normalizeUrl(raw)).hostname;
  } catch {
    return raw;
  }
};