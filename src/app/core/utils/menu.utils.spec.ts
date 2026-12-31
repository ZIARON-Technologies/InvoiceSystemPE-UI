import { MENU } from '../config/menu.config';
import {
  breadcrumbOf,
  filterMenu,
  menuGroups,
  allowedMenu,
  normalize,
  menuPaths,
} from './menu.utils';

describe('menu.utils', () => {
  it('normaliza sin tildes ni mayúsculas', () => {
    expect(normalize('  Notas de CRÉDITO ')).toBe('notas de credito');
  });

  it('filtra hasta el nivel 3 y conserva solo las ramas que coinciden', () => {
    const result = filterMenu(MENU, 'credito');

    expect(result.map((s) => s.id)).toEqual(['sales']);
    expect(menuPaths(result)).toEqual(['/sales/documents/credit-notes']);
  });

  it('si coincide un grupo, muestra todas sus pantallas', () => {
    expect(menuPaths(filterMenu(MENU, 'comprobantes'))).toHaveLength(4);
  });

  it('sin coincidencias devuelve un menú vacío', () => {
    expect(filterMenu(MENU, 'xyz')).toEqual([]);
  });

  it('arma el breadcrumb desde la sección hasta la pantalla', () => {
    expect(breadcrumbOf(MENU, '/sales/documents/receipts').map((c) => c.label)).toEqual([
      'Ventas',
      'Comprobantes',
      'Boletas electrónicas',
    ]);
    expect(breadcrumbOf(MENU, '/no-existe')).toEqual([]);
  });

  it('el menú no pasa de 3 niveles y no repite ids ni rutas', () => {
    const depth = (items = MENU, level = 1): number =>
      Math.max(
        level,
        ...items.map((i) => (i.children ? depth(i.children, level + 1) : level)),
      );
    const ids = [...menuGroups(MENU)];
    const paths = menuPaths(MENU);

    expect(depth()).toBeLessThanOrEqual(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(paths).size).toBe(paths.length);
  });
});

describe('allowedMenu', () => {
  const menu = [
    { id: 'a', label: 'Inicio', route: '/start' },
    {
      id: 'b',
      label: 'Catálogos',
      children: [
        { id: 'b1', label: 'Clientes', route: '/c', permission: 'customers.view' },
        { id: 'b2', label: 'Productos', route: '/p', permission: 'products.view' },
      ],
    },
    {
      id: 'c',
      label: 'Security',
      children: [{ id: 'c1', label: 'Usuarios', route: '/u', permission: 'security.manage' }],
    },
  ];

  it('oculta lo que no tiene permiso y los grupos que quedan vacíos', () => {
    const visible = allowedMenu(menu, (p) => p === 'customers.view');

    expect(visible.map((i) => i.id)).toEqual(['a', 'b']);
    expect(visible[1].children?.map((i) => i.id)).toEqual(['b1']);
  });
});
