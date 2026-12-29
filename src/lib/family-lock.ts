// How the family-only file is locked. scripts/merge.ts locks it and lib/family.ts opens it, so both read this.
import { familyConfig } from "../family-config.ts";

export const SALT = familyConfig.passwordSalt;
export const ROUNDS = 600_000; // slow on purpose, so guessing is too
/** Capitals, spaces and dashes don't matter, so nobody is stuck over how they typed it. */
export const tidy = (password: string) => password.toLowerCase().replace(/[^a-z0-9]/g, "");
