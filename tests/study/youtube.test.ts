import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBrowserUrl, parseYouTubeId } from '../../src/study/youtube.ts';

test('parses common YouTube link formats', () => {
  const id = 'dQw4w9WgXcQ';
  assert.equal(parseYouTubeId(`https://www.youtube.com/watch?v=${id}`), id);
  assert.equal(parseYouTubeId(`https://youtube.com/watch?v=${id}&t=42s`), id);
  assert.equal(parseYouTubeId(`https://m.youtube.com/watch?v=${id}`), id);
  assert.equal(parseYouTubeId(`https://youtu.be/${id}?si=abc`), id);
  assert.equal(parseYouTubeId(`https://www.youtube.com/shorts/${id}`), id);
  assert.equal(parseYouTubeId(`https://www.youtube.com/embed/${id}`), id);
  assert.equal(parseYouTubeId(`https://www.youtube.com/live/${id}?feature=share`), id);
  assert.equal(parseYouTubeId(`youtube.com/watch?v=${id}`), id);
  assert.equal(parseYouTubeId(id), id);
});

test('rejects non-YouTube links and invalid ids', () => {
  assert.equal(parseYouTubeId(''), null);
  assert.equal(parseYouTubeId('https://vimeo.com/123456'), null);
  assert.equal(parseYouTubeId('https://www.youtube.com/watch?v=short'), null);
  assert.equal(parseYouTubeId('https://www.youtube.com/'), null);
  assert.equal(parseYouTubeId('no es un enlace'), null);
});

test('normalizes browser addresses', () => {
  assert.equal(normalizeBrowserUrl('wikipedia.org'), 'https://wikipedia.org');
  assert.equal(normalizeBrowserUrl('  https://es.wikipedia.org/wiki/Portada '), 'https://es.wikipedia.org/wiki/Portada');
  assert.equal(normalizeBrowserUrl('http://example.com/a?b=1'), 'http://example.com/a?b=1');
  assert.equal(normalizeBrowserUrl('hola mundo'), null);
  assert.equal(normalizeBrowserUrl(''), null);
});
