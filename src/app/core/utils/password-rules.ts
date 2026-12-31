import { tx } from '../i18n/tx';
/** Reglas de la contraseña: las mismas que valida la API (ReglasCuenta). */
export interface PasswordRule {
  text: string;
  meets: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  { get text() { return tx('core.least8Characters'); }, meets: (c) => c.length >= 8 },
  { get text() { return tx('core.letter'); }, meets: (c) => /\p{L}/u.test(c) },
  { get text() { return tx('core.number'); }, meets: (c) => /\d/.test(c) },
];

export function validPassword(password: string): boolean {
  return password.length <= 100 && PASSWORD_RULES.every((rule) => rule.meets(password));
}
