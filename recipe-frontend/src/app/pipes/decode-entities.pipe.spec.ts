import { DecodeEntitiesPipe, decodeEntities } from './decode-entities.pipe';

describe('decodeEntities', () => {
  const pipe = new DecodeEntitiesPipe();

  it('decodes decimal, hex and named entities', () => {
    expect(decodeEntities('weren&#039;t')).toBe("weren't");
    expect(decodeEntities('caf&#xe9;')).toBe('café');
    expect(decodeEntities('salt &amp; pepper')).toBe('salt & pepper');
    expect(decodeEntities('&frac12; cup at 180&deg;')).toBe('½ cup at 180°');
  });

  it('turns <br/> (encoded or not) into new lines', () => {
    expect(decodeEntities('line one&lt;br/&gt;line two')).toBe('line one\nline two');
    expect(decodeEntities('a<br>b<BR />c')).toBe('a\nb\nc');
  });

  it('decodes only once, so "&amp;lt;" stays "&lt;"', () => {
    expect(decodeEntities('&amp;lt;')).toBe('&lt;');
  });

  it('leaves unknown or invalid entities alone', () => {
    expect(decodeEntities('&bogus; &#0;')).toBe('&bogus; &#0;');
  });

  it('pipe returns "" for null and undefined', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
    expect(pipe.transform('a &amp; b')).toBe('a & b');
  });
});
