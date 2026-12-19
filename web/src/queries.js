import { useEffect, useSyncExternalStore } from "react";
import { api, getToken } from "./api.js";

const freshnessMs = 5000;
const empty = {};
let token;
const entries = new Map();

function getEntry(path) {
  const currentToken = getToken();
  if (token !== currentToken) {
    token = currentToken;
    entries.clear();
  }
  if (!entries.has(path)) entries.set(path, { snapshot: empty, listeners: new Set() });
  return entries.get(path);
}

function publish(entry, snapshot) {
  entry.snapshot = snapshot;
  entry.listeners.forEach(listener => listener());
}

export function prefetch(path) {
  const entry = getEntry(path);
  if (entry.pending || Date.now() - entry.updatedAt < freshnessMs) return;

  const pending = api(path);
  entry.pending = pending;
  pending.then(data => {
    if (entry.pending !== pending) return;
    entry.pending = null;
    entry.updatedAt = Date.now();
    publish(entry, { data });
  }, error => {
    if (entry.pending !== pending) return;
    entry.pending = null;
    publish(entry, { data: entry.snapshot.data, error: error.message });
  });
}

export function updateQuery(path, update) {
  const entry = getEntry(path);
  entry.pending = null;
  entry.updatedAt = 0;
  publish(entry, { data: update(entry.snapshot.data) });
}

export function useQuery(path, active = true) {
  const entry = getEntry(path);
  const state = useSyncExternalStore(listener => {
    entry.listeners.add(listener);
    return () => entry.listeners.delete(listener);
  }, () => entry.snapshot);

  useEffect(() => {
    if (active) prefetch(path);
  }, [path, active]);

  return state;
}
