import { Injectable, signal } from '@angular/core';
import Swal, {
  SweetAlertIcon,
  SweetAlertOptions,
  SweetAlertPosition,
  SweetAlertResult,
} from 'sweetalert2';

import { ICONS, IconName } from '../../../shared/components/icon/icons';

import { tx } from '../../i18n/tx';
export type AlertType = 'success' | 'error' | 'warning' | 'info' | 'question';

/**
 * Posición de la ventana o del toast (las mismas de SweetAlert2): arriba, al centro o abajo,
 * a la izquierda (`Start`), al medio o a la derecha (`End`).
 */
export enum AlertPosition {
  topStart = 'top-start',
  top = 'top',
  topEnd = 'top-end',
  centerStart = 'center-start',
  center = 'center',
  centerEnd = 'center-end',
  bottomStart = 'bottom-start',
  bottom = 'bottom',
  bottomEnd = 'bottom-end',
}

/** Opciones adicionales de las alertas y confirmaciones. */
export interface AlertOptions {
  /**
   * El mensaje se pinta como HTML. Solo con contenido de la app, nunca con datos que escribió el
   * usuario o que vienen de la API. Por defecto, texto plano.
   */
  html?: boolean;
  /** Texto del botón que acepta (por defecto "Aceptar"; en `confirm`, "Sí"). */
  accept?: string;
  /** Texto del botón que cancela (por defecto "Cancelar"). */
  cancel?: string;
  /** La acción no se puede deshacer (eliminar, quitar acceso): botón en rojo e icono de advertencia. */
  danger?: boolean;
}

const DEFAULT_TITLES: Record<AlertType, string> = {
  get success() { return tx('common.done'); },
  get error() { return tx('core.couldNotCompleted'); },
  get warning() { return tx('core.checkBeforeContinuing'); },
  get info() { return tx('core.keepMind'); },
  get question() { return tx('core.doWantContinue'); },
};

const DEFAULT_MESSAGES: Record<AlertType, string> = {
  get success() { return tx('core.savedSuccessfully'); },
  get error() { return tx('core.somethingWentWrongTryAgain2'); },
  get warning() { return tx('core.checkDataEntered'); },
  get info() { return tx('core.keepInformationMind'); },
  get question() { return tx('core.areSureWantContinue'); },
};

/** Color de cada icono: los tokens de estado de styles.css (se leen al abrir, según el tema). */
const ICON_TOKENS: Record<AlertType, string> = {
  success: '--ok',
  error: '--err',
  warning: '--warn',
  info: '--info',
  question: '--primary',
};

/** Botones con las clases de la app (`.ui-btn`), no con los estilos de SweetAlert2. */
const BUTTON_CLASSES = {
  confirmButton: 'ui-btn ui-btn-primary',
  denyButton: 'ui-btn ui-btn-danger',
  cancelButton: 'ui-btn ui-btn-ghost',
};

/**
 * SweetAlert2 necesita `window.matchMedia`, que no existe en jsdom (las pruebas): ahí no se abre nada y la
 * respuesta es "cerrado sin confirmar".
 */
function canShow(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function';
}

const WITHOUT_WINDOW = { isConfirmed: false, isDenied: false, isDismissed: true } as SweetAlertResult;

/**
 * Dónde se pinta la ventana. Una ventana nativa abierta (`<app-modal>` usa `<dialog>.showModal()`) está en la
 * "capa superior" del navegador y deja inerte el resto de la página: SweetAlert2 debe pintarse dentro de ella
 * para verse encima y recibir el teclado. Con ventanas una dentro de otra (el detalle de un comprobante abierto
 * desde el listado y, encima, la del motivo de anulación) se usa la última: la de más arriba. Si se usara la
 * primera, la confirmación quedaría tapada por la ventana interior.
 */
function destination(): HTMLElement {
  let modals: NodeListOf<HTMLElement>;
  try {
    modals = document.querySelectorAll<HTMLElement>('dialog:modal');
  } catch {
    modals = document.querySelectorAll<HTMLElement>('dialog[open]');
  }
  return modals.length > 0 ? modals[modals.length - 1] : document.body;
}

function tokenColor(token: string): string | undefined {
  if (typeof getComputedStyle !== 'function') {
    return undefined;
  }
  return getComputedStyle(document.documentElement).getPropertyValue(token).trim() || undefined;
}

/** SVG de un icono de la app (Lucide), para ponerlo dentro de un botón de SweetAlert2. */
function svgIcon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}

/**
 * Pone los iconos en los botones después de pintarlos (SweetAlert2 limpia el HTML de los textos de
 * los botones, así que no se pueden pasar ahí).
 */
function injectButtonIcons(icons: {
  confirm?: IconName;
  deny?: IconName;
  cancel?: IconName;
}): (popup: HTMLElement) => void {
  return (popup: HTMLElement) => {
    const pairs: [string, IconName | undefined][] = [
      ['.swal2-confirm', icons.confirm],
      ['.swal2-deny', icons.deny],
      ['.swal2-cancel', icons.cancel],
    ];
    for (const [selector, icon] of pairs) {
      const button = popup.querySelector<HTMLElement>(selector);
      if (button && icon) {
        button.prepend(svgIcon(icon));
      }
    }
  };
}

/**
 * Mensajes, alertas, confirmaciones y toasts con SweetAlert2, con el aspecto de la app (tokens de
 * styles.css, sección 8: claro y oscuro) y los botones `.ui-btn`. Traído de Peajes con la misma API.
 *
 * - `success` / `error` / `warning` / `info`: aviso con un botón "Aceptar".
 * - `confirm`: pregunta con "Sí" y "Cancelar". Abre con el foco en "Sí" (Enter confirma), ← → cambian
 *   de botón y Escape cancela. Para las confirmaciones de procesos usar `ConfirmService.preguntar`,
 *   que la usa por debajo.
 * - `decidir`: tres salidas (p. ej. guardar, descartar o seguir editando).
 * - `toast`: aviso breve que se cierra solo, abajo a la derecha por defecto. Para los avisos de las
 *   pantallas usar `ToastService.mostrar`, que lo usa por debajo.
 *
 * Al cerrar, el foco vuelve a donde estaba (para seguir con el teclado).
 */
@Injectable({ providedIn: 'root' })
export class AlertService {
  /** Posición de las ventanas. Por defecto, al centro. */
  readonly position = signal<AlertPosition>(AlertPosition.center);

  /** Posición de los toasts. Por defecto, abajo a la derecha. */
  readonly toastPosition = signal<AlertPosition>(AlertPosition.bottomEnd);

  setPosition(pos: AlertPosition): void {
    this.position.set(pos);
  }

  setToastPosition(pos: AlertPosition): void {
    this.toastPosition.set(pos);
  }

  success(
    position?: AlertPosition,
    message?: string,
    title?: string,
    options?: AlertOptions,
  ): Promise<SweetAlertResult> {
    return this.showAlert('success', position, message, title, options);
  }

  error(
    position?: AlertPosition,
    message?: string,
    title?: string,
    options?: AlertOptions,
  ): Promise<SweetAlertResult> {
    return this.showAlert('error', position, message, title, options);
  }

  warning(
    position?: AlertPosition,
    message?: string,
    title?: string,
    options?: AlertOptions,
  ): Promise<SweetAlertResult> {
    return this.showAlert('warning', position, message, title, options);
  }

  info(
    position?: AlertPosition,
    message?: string,
    title?: string,
    options?: AlertOptions,
  ): Promise<SweetAlertResult> {
    return this.showAlert('info', position, message, title, options);
  }

  /**
   * Pregunta antes de un proceso. `result.isConfirmed` es `true` solo si eligió "Sí".
   * Escape, "Cancelar" o la ✕ la cierran sin confirmar; un clic fuera no la cierra.
   */
  confirm(
    position?: AlertPosition,
    message?: string,
    title?: string,
    options?: AlertOptions,
  ): Promise<SweetAlertResult> {
    const type: AlertType = options?.danger ? 'warning' : 'question';
    return this.fire(position, {
      ...this.body(message ?? DEFAULT_MESSAGES.question, options),
      icon: type as SweetAlertIcon,
      iconColor: tokenColor(ICON_TOKENS[type]),
      title: title ?? DEFAULT_TITLES.question,
      showCancelButton: true,
      confirmButtonText: options?.accept ?? tx('core.yes'),
      cancelButtonText: options?.cancel ?? tx('common.cancel'),
      customClass: {
        ...BUTTON_CLASSES,
        confirmButton: options?.danger ? 'ui-btn ui-btn-danger' : BUTTON_CLASSES.confirmButton,
      },
      focusConfirm: true,
      allowOutsideClick: false,
      allowEscapeKey: true,
      didOpen: injectButtonIcons({ confirm: 'check', cancel: 'x' }),
    });
  }

  /**
   * Tres salidas para que el usuario decida, p. ej. ante cambios sin guardar:
   * "Guardar cambios" (`confirmar`), "Descartar cambios" (`alternativa`) o "Seguir editando"
   * (`cancelar`, también con Escape).
   */
  async decide(
    message: string,
    title: string,
    buttons: { confirm: string; alternative: string; cancel: string },
  ): Promise<'confirm' | 'alternative' | 'cancel'> {
    const result = await this.fire(undefined, {
      icon: 'warning',
      iconColor: tokenColor(ICON_TOKENS.warning),
      title,
      text: message,
      showDenyButton: true,
      showCancelButton: true,
      confirmButtonText: buttons.confirm,
      denyButtonText: buttons.alternative,
      cancelButtonText: buttons.cancel,
      focusConfirm: true,
      allowOutsideClick: false,
      allowEscapeKey: true,
      didOpen: injectButtonIcons({ confirm: 'save', deny: 'trash-2', cancel: 'pencil' }),
    });
    if (result.isConfirmed) {
      return 'confirm';
    }
    if (result.isDenied) {
      return 'alternative';
    }
    return 'cancel';
  }

  /**
   * Aviso breve que no interrumpe y se cierra solo (se pausa con el mouse encima).
   * Con `message` vacío (`''`) se muestra solo el título.
   */
  toast(
    type: AlertType,
    position?: AlertPosition,
    message?: string,
    title?: string,
    durationMs = 4000,
  ): Promise<SweetAlertResult> {
    if (position) {
      this.toastPosition.set(position);
    }
    if (!canShow()) {
      return Promise.resolve(WITHOUT_WINDOW);
    }
    const text = message ?? DEFAULT_MESSAGES[type];
    return Swal.fire({
      toast: true,
      position: this.toastPosition() as SweetAlertPosition,
      icon: type as SweetAlertIcon,
      iconColor: tokenColor(ICON_TOKENS[type]),
      title: title ?? DEFAULT_TITLES[type],
      ...(text ? { text } : {}),
      showConfirmButton: false,
      showCloseButton: true,
      closeButtonAriaLabel: tx('core.closeNotice'),
      timer: durationMs,
      timerProgressBar: true,
      target: destination(),
      didOpen: (popup) => {
        popup.addEventListener('mouseenter', Swal.stopTimer);
        popup.addEventListener('mouseleave', Swal.resumeTimer);
      },
    });
  }

  // ─── Interno ──────────────────────────────────────────────────────────────

  private showAlert(
    type: AlertType,
    position?: AlertPosition,
    message?: string,
    title?: string,
    options?: AlertOptions,
  ): Promise<SweetAlertResult> {
    return this.fire(position, {
      ...this.body(message ?? DEFAULT_MESSAGES[type], options),
      icon: type as SweetAlertIcon,
      iconColor: tokenColor(ICON_TOKENS[type]),
      title: title ?? DEFAULT_TITLES[type],
      confirmButtonText: options?.accept ?? 'Aceptar',
      didOpen: injectButtonIcons({ confirm: 'check' }),
    });
  }

  private body(message: string, options?: AlertOptions): SweetAlertOptions {
    return options?.html ? { html: message } : { text: message };
  }

  /** Opciones comunes de las ventanas (no de los toasts). */
  private fire(
    position: AlertPosition | undefined,
    options: SweetAlertOptions,
  ): Promise<SweetAlertResult> {
    if (position) {
      this.position.set(position);
    }
    if (!canShow()) {
      return Promise.resolve(WITHOUT_WINDOW);
    }
    return Swal.fire({
      position: this.position() as SweetAlertPosition,
      buttonsStyling: false,
      customClass: BUTTON_CLASSES,
      cancelButtonText: tx('common.cancel'),
      closeButtonAriaLabel: tx('common.close'),
      // Sin esto SweetAlert2 cambia la altura del <body> y el layout salta.
      heightAuto: false,
      returnFocus: true,
      target: destination(),
      ...options,
    });
  }
}
