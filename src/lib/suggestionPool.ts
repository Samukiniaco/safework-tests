// Curated seed list of well-known SST-related accounts. Empty by default — the
// SuggestedFollows component falls back to top profiles by follower count when
// no curated profiles exist in the database yet.
export const CURATED_SUGGESTION_NAMES: string[] = [
  // Add display-name matches to promote known SST influencers when present in `profiles`.
  // Examples (will only show if a matching profile exists):
  // 'Mario Sobral', 'Renato Boscheti', 'Sebastião Ferreira', 'Cosmo Palasio'
];

// Stable shuffle: deterministic permutation based on a seed string.
export const shuffleWithSeed = <T,>(arr: T[], seed: string): T[] => {
  const out = [...arr];
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = (h * 16777619) >>> 0;
  }
  for (let i = out.length - 1; i > 0; i--) {
    h = (h * 16777619 + 1) >>> 0;
    const j = h % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};