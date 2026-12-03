import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_GLOSSARY_ENTRIES,
  GLOSSARY_INDEX_KEYS,
  filterGlossaryEntries,
  groupGlossaryByIndex,
} from '../lib/glossary-data';

test('Glossary: includes IDX broker entries and domain technical terms with valid relatedIds', () => {
  const ids = new Set(ALL_GLOSSARY_ENTRIES.map((e) => e.id));
  assert.ok(ids.has('broker-AK'), 'Expected UBS (AK) broker entry');
  assert.ok(ids.has('broker-YP'), 'Expected Mirae (YP) broker entry');
  assert.ok(ids.has('invalidation-level'), 'Expected Invalidation Level term');
  assert.ok(ids.has('g-acc'), 'Expected G ACC term');
  assert.ok(ids.has('confluence'), 'Expected Confluence term');

  for (const entry of ALL_GLOSSARY_ENTRIES) {
    assert.ok(entry.indexLetter.length === 1, `Invalid indexLetter for ${entry.id}`);
    for (const relId of entry.relatedIds) {
      assert.ok(ids.has(relId), `Broken relatedId "${relId}" on "${entry.id}"`);
    }
  }
});

test('Glossary: filterGlossaryEntries filters by category and query across title, code, summary, and tags', () => {
  const brokerOnly = filterGlossaryEntries(ALL_GLOSSARY_ENTRIES, '', 'BROKER');
  assert.ok(brokerOnly.length > 0);
  assert.ok(brokerOnly.every((e) => e.category === 'BROKER'));

  const ypMatch = filterGlossaryEntries(ALL_GLOSSARY_ENTRIES, '  yp  ', 'ALL');
  assert.ok(ypMatch.some((e) => e.id === 'broker-YP'));

  const waveMatch = filterGlossaryEntries(ALL_GLOSSARY_ENTRIES, 'fibonacci', 'WAVE');
  assert.ok(waveMatch.length >= 1);
  assert.ok(waveMatch.every((e) => e.category === 'WAVE'));

  const emptyMatch = filterGlossaryEntries(ALL_GLOSSARY_ENTRIES, 'xyzzznonexistent999', 'ALL');
  assert.strictEqual(emptyMatch.length, 0);
});

test('Glossary: groupGlossaryByIndex orders # then A-Z and tracks active jump rail keys', () => {
  assert.strictEqual(GLOSSARY_INDEX_KEYS[0], '#');
  assert.strictEqual(GLOSSARY_INDEX_KEYS[1], 'A');
  assert.strictEqual(GLOSSARY_INDEX_KEYS[GLOSSARY_INDEX_KEYS.length - 1], 'Z');
  assert.strictEqual(GLOSSARY_INDEX_KEYS.length, 27);

  const grouped = groupGlossaryByIndex(ALL_GLOSSARY_ENTRIES);
  assert.ok(grouped.groups.length > 5);
  assert.ok(grouped.activeKeys.has('A'));
  assert.ok(grouped.activeKeys.has('G'));

  const keys = grouped.groups.map((g) => g.letter);
  const sortedCopy = [...keys].sort((a, b) => {
    if (a === '#') return -1;
    if (b === '#') return 1;
    return a.localeCompare(b);
  });
  assert.deepStrictEqual(keys, sortedCopy);
});
