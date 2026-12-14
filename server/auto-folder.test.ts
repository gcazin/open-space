import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildFolderArgs, candidatesFrom, matchByName, readFolderOutput } from './auto-folder.ts';

describe('automatic folder', () => {
  const candidate = (label: string, project = true) => ({ path: `/r/${label}`, label, project });
  const output = (result: string, isError = false) => JSON.stringify({ result, is_error: isError });

  it('matches a cited project name as a whole word, case ignored', () => {
    const found = matchByName('Corrige le paywall de Kiin-Backend', [candidate('Sites/kiin-backend'), candidate('Sites/kiin-frontend')]);
    assert.deepEqual(found.map((entry) => entry.label), ['Sites/kiin-backend']);
  });

  it('ignores grouping folders and names under 4 characters', () => {
    assert.deepEqual(matchByName('mes Applications, le test et api', [candidate('Applications', false), candidate('test'), candidate('api')]), []);
  });

  it('does not match a name inside a longer word', () => {
    assert.deepEqual(matchByName('kiin-backend-v2 est cassé', [candidate('kiin-backend')]), []);
  });

  it('returns every cited project when several are', () => {
    assert.equal(matchByName('kiin-backend et kiin-frontend', [candidate('kiin-backend'), candidate('kiin-frontend')]).length, 2);
  });

  it('reads only a label of the list', () => {
    const labels = ['Sites/kiin-backend'];
    assert.equal(readFolderOutput(output('Sites/kiin-backend'), labels), 'Sites/kiin-backend');
    assert.equal(readFolderOutput(output(' Sites/kiin-backend\n'), labels), 'Sites/kiin-backend');
    assert.equal(readFolderOutput(output('/etc'), labels), null);
    assert.equal(readFolderOutput(output('-'), labels), null);
    assert.equal(readFolderOutput(output('Sites/kiin-backend', true), labels), null);
    assert.equal(readFolderOutput('not json', labels), null);
  });

  it('builds Haiku arguments outside any folder settings, with the rule and a truncated message', () => {
    const args = buildFolderArgs('x'.repeat(3000), ['a', 'b'], 'KIIN- = kiin-backend');
    for (const flag of ['--model', 'haiku', '--strict-mcp-config', '--no-session-persistence', '--disable-slash-commands']) assert.ok(args.includes(flag), flag);
    assert.ok(args.join(' ').includes('KIIN- = kiin-backend'));
    assert.ok(!args.at(-1)?.includes('x'.repeat(2001)));
    assert.ok(args.at(-1)?.includes('a\n'));
  });

  it('keeps the 300 most recent candidates, labelled relative to their root', () => {
    const directories = Array.from({ length: 400 }, (_, index) => `/nowhere-root/p${index}`);
    const list = candidatesFrom(directories, ['/nowhere-root']);
    assert.equal(list.length, 300);
    assert.equal(list[0].label, 'p0');
    assert.equal(list[0].path, '/nowhere-root/p0');
  });
});
