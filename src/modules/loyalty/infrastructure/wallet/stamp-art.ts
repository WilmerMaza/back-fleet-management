/**
 * Punto único para dibujar los sellos de un diseño en cualquier lienzo.
 *
 * Lo usan el hero público de Google, el strip del pase Apple y la vista
 * previa del editor, para que lo que el negocio ve antes de publicar sea el
 * mismo dibujo que llega al teléfono.
 */
import type { StampIconName } from '../../domain/pass-design.js';
import { STAMP_BACKGROUND_SCRIM_OPACITY } from '../../domain/stamp-background.js';
import {
  STAMP_CANVAS,
  buildStampHeroSvg,
  planStampHero,
  resolveStampTheme,
  type StampCanvasName,
} from './loyalty-stamp-hero.js';

export interface StampArtDesign {
  backgroundColor: string;
  stampColor: string | null;
  stampPendingColor: string | null;
  stampIcon: StampIconName;
}

export function buildStampArtSvg(input: {
  design: StampArtDesign;
  visitsInCycle: number;
  visitsRequired: number;
  canvas: StampCanvasName;
  /** Hay foto debajo: el fondo pasa a velo translúcido. */
  withBackground: boolean;
}): string {
  const theme = resolveStampTheme({
    backgroundColor: input.design.backgroundColor,
    filledColor: input.design.stampColor,
    pendingColor: input.design.stampPendingColor,
  });
  const plan = planStampHero(input.visitsInCycle, input.visitsRequired, STAMP_CANVAS[input.canvas]);
  return buildStampHeroSvg(plan, theme, input.design.stampIcon, {
    scrimOpacity: input.withBackground ? STAMP_BACKGROUND_SCRIM_OPACITY : undefined,
  });
}
