"use client";
import { createStore, get, set, del } from "idb-keyval";

/** Guest progress: a UUID in localStorage, the attempt snapshot in IndexedDB (`underhood-guest`). */
const store = () => createStore("underhood-guest", "attempts");

export function guestId(): string {
  let id = localStorage.getItem("underhood.guestId");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("underhood.guestId", id);
  }
  return id;
}
export const loadGuest = <T,>(key: string) => get<T>(key, store());
export const saveGuest = (key: string, v: unknown) => set(key, v, store());
export const clearGuest = (key: string) => del(key, store());
export const GUEST_INTRO_KEY = "intro";
