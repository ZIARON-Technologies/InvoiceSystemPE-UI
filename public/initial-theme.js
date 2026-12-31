// Applies the saved theme before Angular loads (avoids the light-to-dark flicker).
// Same logic as core/services/ui/theme.service.ts. It lives in its own file (not inline) so the
// content security policy (CSP) does not have to allow inline scripts: see docs/SECURITY.md.
try {
  var t = localStorage.getItem('isp-theme');
  var dark =
    t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  if (dark) document.documentElement.classList.add('dark');
} catch (e) {}
