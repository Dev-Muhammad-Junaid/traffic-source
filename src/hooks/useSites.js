import { useCallback, useEffect, useState } from 'react';

// One list of the user's products for the nav switcher and page headers.
// Kept for the life of the tab so moving between pages doesn't refetch it.
let cache = null;
let inflight = null;
const listeners = new Set();

async function load(force = false) {
  if (cache && !force) return cache;
  if (inflight && !force) return inflight;
  inflight = fetch('/api/sites', { credentials: 'same-origin' })
    .then((res) => (res.ok ? res.json() : { sites: [] }))
    .then((data) => {
      cache = data.sites || [];
      listeners.forEach((fn) => fn(cache));
      return cache;
    })
    .catch(() => cache || [])
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useSites() {
  const [sites, setSites] = useState(cache);

  useEffect(() => {
    listeners.add(setSites);
    load().then(setSites);
    return () => listeners.delete(setSites);
  }, []);

  const refresh = useCallback(() => load(true), []);
  return { sites: sites || [], loaded: sites !== null, refresh };
}

/** Drop the cached list, e.g. after adding or deleting a product. */
export function invalidateSites() {
  cache = null;
  return load(true);
}
