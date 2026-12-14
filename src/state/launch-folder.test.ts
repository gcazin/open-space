import assert from 'node:assert/strict';
import test from 'node:test';
import type { SessionOptions } from '../../shared/protocol.ts';
import { launchFolderOptions, trustAnswer } from './launch-folder.ts';

const ready = { autoSetting: true, folderTyped: '', headerProject: '', resuming: false, message: 'corrige kiin-backend' };

test('asks the server to pick the folder only when nothing was chosen and there is a message', () => {
  assert.deepEqual(launchFolderOptions(ready), { autoFolder: true });
  assert.deepEqual(launchFolderOptions({ ...ready, autoSetting: false }), {});
  assert.deepEqual(launchFolderOptions({ ...ready, folderTyped: '~/Labo/x' }), {});
  assert.deepEqual(launchFolderOptions({ ...ready, headerProject: '/Labo/x' }), {});
  assert.deepEqual(launchFolderOptions({ ...ready, resuming: true }), {});
  assert.deepEqual(launchFolderOptions({ ...ready, message: '   ' }), {});
});

test('answers the trust dialog of a folder picked automatically', () => {
  const options: SessionOptions = { cwd: '/Labo', text: 'corrige', autoFolder: true };
  const auto = { fallback: '/Labo', reason: 'model' as const };
  assert.deepEqual(trustAnswer(options, '/Labo/kiin', auto, 'fallback'), { cwd: '/Labo', text: 'corrige' });
  assert.deepEqual(trustAnswer(options, '/Labo/kiin', auto, 'folder'), { cwd: '/Labo/kiin', text: 'corrige', trust: 'folder', autoChosen: 'model' });
  assert.deepEqual(trustAnswer(options, '/Labo/kiin', auto, 'restricted'), { cwd: '/Labo/kiin', text: 'corrige', trust: 'restricted', autoChosen: 'model' });
});

test('answers the trust dialog of a folder the user chose as before', () => {
  const options: SessionOptions = { cwd: '/Labo/kiin', text: 'corrige' };
  assert.deepEqual(trustAnswer(options, '/Labo/kiin', undefined, 'folder'), { cwd: '/Labo/kiin', text: 'corrige', trust: 'folder' });
  assert.deepEqual(trustAnswer(options, '/Labo/kiin', undefined, 'restricted'), { cwd: '/Labo/kiin', text: 'corrige', trust: 'restricted' });
});
