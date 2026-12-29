// The close relatives who aren't on the open site. They come in a locked file that only the family's password opens.
import url from "@/data/family.json?url";
import { ROUNDS, SALT, tidy } from "@/lib/family-lock";
import { fetchJson } from "@/lib/later";
import type { Person } from "@/types";

// The key made from the password is kept on the phone, not the password.
const KEY = "family-key";
function saved() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
interface Locked {
  iv: string;
  locked: string;
}
let pending: Promise<Locked> | undefined;
function loadLocked(): Promise<Locked> {
  return (pending ??= fetchJson<Locked>(url).catch((e) => {
    pending = undefined;
    throw e;
  }));
}
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** Opens the file with a key. Nothing if the key is wrong. */
async function open(key: string, box?: Locked): Promise<Person[] | undefined> {
  const { iv, locked } = box ?? (await loadLocked()),
    opener = await crypto.subtle.importKey("raw", bytes(key), "AES-GCM", false, ["decrypt"]);
  let text;
  try {
    text = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(iv) }, opener, bytes(locked));
  } catch {
    return undefined;
  }
  return JSON.parse(new TextDecoder().decode(text)) as Person[];
}
const text = (s: string) => new TextEncoder().encode(s);
async function keyFrom(password: string) {
  const base = await crypto.subtle.importKey("raw", text(tidy(password)), "PBKDF2", false, ["deriveBits"]),
    key = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt: text(SALT), iterations: ROUNDS },
      base,
      256,
    );
  return btoa(String.fromCharCode(...new Uint8Array(key)));
}
/** Opens the file with a password, and remembers it. Nothing if the password is wrong. */
export async function letIn(password: string): Promise<Person[] | undefined> {
  const [key, box] = await Promise.all([keyFrom(password), loadLocked()]),
    list = await open(key, box);
  if (!list) return;
  try {
    localStorage.setItem(KEY, key);
  } catch {
    // Storage is blocked: they are asked again next time.
  }
  return list;
}
/** Who to show when the site opens. The rest of the site must open even if this can't. */
export async function familyPeople(): Promise<Person[]> {
  const key = saved();
  if (!key) return [];
  try {
    return (await open(key)) ?? [];
  } catch {
    return [];
  }
}
