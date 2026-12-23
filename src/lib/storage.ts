// The single place where the app reads and writes saved data (browser localStorage).
// Moving the data elsewhere later means changing only this file.
import { useSyncExternalStore } from "react";

import type { Activity, ActivityKind, ChatMessage, ResearchState, Schedule, Task } from "./types";

interface Store<T> {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
  fallback: T;
}

function createStore<T>(key: string, fallback: T): Store<T> {
  let value = fallback;
  let loaded = false;
  const listeners = new Set<() => void>();

  const get = (): T => {
    if (!loaded) {
      loaded = true;
      try {
        const raw = window.localStorage.getItem(key);
        if (raw !== null) value = JSON.parse(raw) as T;
      } catch {
        value = fallback;
      }
    }
    return value;
  };

  const set: Store<T>["set"] = (next) => {
    value = typeof next === "function" ? (next as (prev: T) => T)(get()) : next;
    loaded = true;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage full or blocked: keep the value in memory for this visit.
    }
    listeners.forEach((listener) => listener());
  };

  const subscribe: Store<T>["subscribe"] = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return { get, set, subscribe, fallback };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, () => store.fallback);
}

const EMPTY_TASKS: Task[] = [];
const EMPTY_ACTIVITY: Activity[] = [];
const EMPTY_CHAT: ChatMessage[] = [];
const EMPTY_RESEARCH: ResearchState = {
  input: "",
  summary: "",
  insights: "",
  recommendations: "",
};

export const tasksStore = createStore<Task[]>("awpa.tasks", EMPTY_TASKS);
export const scheduleStore = createStore<Schedule | null>("awpa.schedule", null);
export const researchStore = createStore<ResearchState>("awpa.research", EMPTY_RESEARCH);
export const chatStore = createStore<ChatMessage[]>("awpa.chat", EMPTY_CHAT);
export const activityStore = createStore<Activity[]>("awpa.activity", EMPTY_ACTIVITY);

export function newId(): string {
  return crypto.randomUUID();
}

export function logActivity(kind: ActivityKind, text: string): void {
  activityStore.set((prev) => [{ id: newId(), kind, text, at: Date.now() }, ...prev].slice(0, 20));
}
