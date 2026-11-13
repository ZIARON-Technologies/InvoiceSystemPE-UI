import { fechaCorta, hoyPeru, sumarDias } from './fechas';

describe('fechas en hora de Perú', () => {
  it('hoy se cuenta en Perú (UTC−5)', () => {
    // 13/11/2026 a las 03:00 UTC todavía es 12/11 en Lima.
    expect(hoyPeru(new Date('2026-11-13T03:00:00Z'))).toBe('2026-11-12');
    expect(hoyPeru(new Date('2026-11-13T06:00:00Z'))).toBe('2026-11-13');
  });

  it('suma días cruzando meses y años', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(sumarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('muestra la fecha como dd/mm/aaaa', () => {
    expect(fechaCorta('2026-11-09')).toBe('09/11/2026');
  });
});
