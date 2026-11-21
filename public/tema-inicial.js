// Aplica el tema guardado antes de que cargue Angular (evita el parpadeo claro → oscuro).
// Misma lógica que core/services/ui/theme.service.ts. Va en un archivo aparte (no en línea) para que la
// política de seguridad de contenido (CSP) no tenga que permitir scripts en línea: ver docs/SEGURIDAD.md.
try {
  var t = localStorage.getItem('isp-tema');
  var oscuro =
    t === 'oscuro' || (t !== 'claro' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (oscuro) document.documentElement.classList.add('dark');
} catch (e) {}
