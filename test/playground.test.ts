import { describe, expect, test } from 'bun:test';
import { renderPlaygrounds } from '../src/components/playground/render';

const blocksOf = (html: string) => html.split('class="catalog-visual catalog-visual--').slice(1).filter(part => /^[a-z-]+ property-stage playground"/.test(part));

describe('renderPlaygrounds', () => {
  const html = renderPlaygrounds({
    id: 'property-size', slug: 'dialog', row: true, tools: { open: 'alarm' },
    frameworks: [{ id: 'vanilla', label: 'Vanilla', logo: '<svg/>' }, { id: 'react', label: 'React', logo: '<svg/>' }],
    values: [
      { key: 'small', name: 'small dialog', figure: '<figure>1</figure>', codes: [{ framework: 'vanilla', html: 'v' }, { framework: 'react', html: 'r' }] },
      { key: 'plain', name: 'plain dialog', figure: '<figure>2</figure>', tools: { mode: false } },
    ],
  });

  test('lays the blocks out in a row when asked', () => {
    expect(html.startsWith('<div class="playground-group playground-group--row">')).toBe(true);
  });

  test('starts the open button off, its label naming the value', () => {
    expect(html).toContain('playground__tool--open playground__reveal" data-icon="alarm" aria-label="Open the small dialog" disabled');
  });

  test('gives a value with code its code button, its view, and a framework menu when it has several', () => {
    const [withCode] = blocksOf(html);
    expect(withCode).toContain('aria-controls="property-size-small-code"');
    expect(withCode).toContain('<div class="playground__code" id="property-size-small-code" hidden>');
    expect(withCode).toContain('<pre class="playground__source" data-framework="vanilla">v</pre>');
    expect(withCode).toContain('<pre class="playground__source" data-framework="react" hidden>r</pre>');
    expect(withCode).toContain('playground__tool--framework');
  });

  test('leaves out what a value has not: no code button without code, no mode button when it says so', () => {
    const [, plain] = blocksOf(html);
    expect(plain).not.toContain('playground__tool--code');
    expect(plain).not.toContain('playground__tool--mode');
    expect(plain).toContain('playground__tool--open');
  });
});
