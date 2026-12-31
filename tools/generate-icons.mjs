// Genera src/app/shared/components/icon/icons.ts con los iconos de Lucide que usa la app.
// Uso: npm i --no-save lucide-static@0.460.0 && node tools/generate-icons.mjs
// Para agregar un icono: añadir su nombre (el de https://lucide.dev/icons) a ICONOS y volver a ejecutar.
import { readFileSync, writeFileSync } from 'node:fs';

const ICONS = [
  // Layout
  'menu',
  'search',
  'x',
  'chevron-down',
  'chevron-right',
  'chevrons-left',
  'chevrons-up-down',
  'check',
  'sun',
  'moon',
  'monitor',
  'maximize',
  'minimize',
  'log-out',
  'user',
  'building-2',
  'ellipsis',
  'plus',
  'arrow-right',
  'arrow-left',
  'circle',
  // Menú
  'house',
  'layout-dashboard',
  'shopping-cart',
  'file-plus-2',
  'files',
  'file-text',
  'file-minus-2',
  'archive',
  'book-open',
  'users',
  'package',
  'chart-column',
  'settings',
  'list-ordered',
  'shield-check',
  'user-cog',
  'credit-card',
  'receipt-text',
  'file-spreadsheet',
  // Contenido
  'banknote',
  'file-check-2',
  'clock-3',
  'circle-alert',
  'shield-alert',
  'construction',
  'download',
  'send',
  'file-code-2',
  'info',
  // Sesión y formularios
  'eye',
  'eye-off',
  'lock',
  'mail',
  'loader-circle',
  'circle-check',
  'history',
  'user-plus',
  'key-round',
  'triangle-alert',
  // Mantenimientos (tablas, formularios, seguridad)
  'pencil',
  'trash-2',
  'copy',
  'shield',
  'user-check',
  'user-x',
  'map-pin',
  'phone',
  'save',
  'chevron-left',
  'ban',
  'rotate-ccw',
  'id-card',
  'list-checks',
  // Selectores de fecha y mensajes
  'calendar',
  'calendar-clock',
  'calendar-days',
  'calendar-range',
  'zap',
  'circle-help',
  // Etapa 8: guías de remisión, webhooks y empresa
  'truck',
  'webhook',
  'power',
];

const base = 'node_modules/lucide-static/icons';
const entries = ICONS.map((name) => {
  const svg = readFileSync(`${base}/${name}.svg`, 'utf8');
  const body = svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/\s*\n\s*/g, '')
    .trim();
  return `  '${name}': '${body.replace(/'/g, "\\'")}',`;
});

const output = `// Archivo generado por tools/generate-icons.mjs — no editar a mano.
// Iconos de Lucide (https://lucide.dev), licencia ISC. Solo el contenido interno de cada <svg>.
export const ICONS: Record<string, string> = {
${entries.join('\n')}
};

export type IconName = ${ICONS.map((n) => `'${n}'`).join(' | ')};
`;
writeFileSync('src/app/shared/components/icon/icons.ts', output);
console.log(`${ICONS.length} iconos generados.`);
