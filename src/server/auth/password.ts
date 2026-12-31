import bcrypt from "bcryptjs";

const ROUNDS = 10;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

/** Basic password policy shared by the register endpoint and the UI. */
export function validatePassword(plain: string): string | null {
  if (plain.length < 8) return "Password must be at least 8 characters";
  if (plain.length > 200) return "Password is too long";
  return null;
}
