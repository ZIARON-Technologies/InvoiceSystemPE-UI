/** Reglas de la contraseña: las mismas que valida la API (ReglasCuenta). */
export interface PasswordRule {
  text: string;
  meets: (password: string) => boolean;
}

export const PASSWORD_RULES: PasswordRule[] = [
  { text: 'Al menos 8 caracteres', meets: (c) => c.length >= 8 },
  { text: 'Una letra', meets: (c) => /\p{L}/u.test(c) },
  { text: 'Un número', meets: (c) => /\d/.test(c) },
];

export function validPassword(password: string): boolean {
  return password.length <= 100 && PASSWORD_RULES.every((rule) => rule.meets(password));
}
