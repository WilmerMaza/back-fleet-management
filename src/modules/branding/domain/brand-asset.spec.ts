/**
 * Pruebas de reglas puras de archivos de marca.
 */
import { describe, expect, it } from 'vitest';
import { brandAssetKey, isBrandAssetKind, svgHasExternalReferences } from './brand-asset.js';

describe('brand-asset', () => {
  it('reconoce solo logo e isotipo', () => {
    expect(isBrandAssetKind('logo')).toBe(true);
    expect(isBrandAssetKind('symbol')).toBe(true);
    expect(isBrandAssetKind('favicon')).toBe(false);
  });

  it('arma la clave por negocio y tipo', () => {
    expect(brandAssetKey('b1', 'logo', 'abc')).toBe('businesses/b1/branding/logo-abc.png');
  });

  it('acepta SVG autocontenido', () => {
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g"/></defs><rect fill="url(#g)"/><use href="#g"/></svg>';
    expect(svgHasExternalReferences(svg)).toBe(false);
  });

  it.each([
    '<svg><script>alert(1)</script></svg>',
    '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg/>',
    '<svg><image href="https://evil.test/a.png"/></svg>',
    '<svg><image xlink:href="file:///etc/passwd"/></svg>',
    '<svg><style>rect{fill:url(https://evil.test/x)}</style></svg>',
  ])('rechaza SVG con referencias externas: %s', (svg) => {
    expect(svgHasExternalReferences(svg)).toBe(true);
  });
});
