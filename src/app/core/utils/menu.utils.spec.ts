import { MENU } from '../config/menu.config';
import {
  breadcrumbDe,
  filtrarMenu,
  gruposDelMenu,
  menuPermitido,
  normalizar,
  rutasDelMenu,
} from './menu.utils';

describe('menu.utils', () => {
  it('normaliza sin tildes ni mayúsculas', () => {
    expect(normalizar('  Notas de CRÉDITO ')).toBe('notas de credito');
  });

  it('filtra hasta el nivel 3 y conserva solo las ramas que coinciden', () => {
    const resultado = filtrarMenu(MENU, 'credito');

    expect(resultado.map((s) => s.id)).toEqual(['ventas']);
    expect(rutasDelMenu(resultado)).toEqual(['/ventas/comprobantes/notas-credito']);
  });

  it('si coincide un grupo, muestra todas sus pantallas', () => {
    expect(rutasDelMenu(filtrarMenu(MENU, 'comprobantes'))).toHaveLength(4);
  });

  it('sin coincidencias devuelve un menú vacío', () => {
    expect(filtrarMenu(MENU, 'xyz')).toEqual([]);
  });

  it('arma el breadcrumb desde la sección hasta la pantalla', () => {
    expect(breadcrumbDe(MENU, '/ventas/comprobantes/boletas').map((c) => c.label)).toEqual([
      'Ventas',
      'Comprobantes',
      'Boletas electrónicas',
    ]);
    expect(breadcrumbDe(MENU, '/no-existe')).toEqual([]);
  });

  it('el menú no pasa de 3 niveles y no repite ids ni rutas', () => {
    const profundidad = (items = MENU, nivel = 1): number =>
      Math.max(
        nivel,
        ...items.map((i) => (i.children ? profundidad(i.children, nivel + 1) : nivel)),
      );
    const ids = [...gruposDelMenu(MENU)];
    const rutas = rutasDelMenu(MENU);

    expect(profundidad()).toBeLessThanOrEqual(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(rutas).size).toBe(rutas.length);
  });
});

describe('menuPermitido', () => {
  const menu = [
    { id: 'a', label: 'Inicio', route: '/inicio' },
    {
      id: 'b',
      label: 'Catálogos',
      children: [
        { id: 'b1', label: 'Clientes', route: '/c', permiso: 'clientes.ver' },
        { id: 'b2', label: 'Productos', route: '/p', permiso: 'productos.ver' },
      ],
    },
    {
      id: 'c',
      label: 'Seguridad',
      children: [{ id: 'c1', label: 'Usuarios', route: '/u', permiso: 'seguridad.administrar' }],
    },
  ];

  it('oculta lo que no tiene permiso y los grupos que quedan vacíos', () => {
    const visible = menuPermitido(menu, (p) => p === 'clientes.ver');

    expect(visible.map((i) => i.id)).toEqual(['a', 'b']);
    expect(visible[1].children?.map((i) => i.id)).toEqual(['b1']);
  });
});
