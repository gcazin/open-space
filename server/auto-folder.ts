// The folder for a new session, from its first message (Preferences.autoFolder): a project whose name the message
// cites, else Haiku's pick among the projects, asked in a `claude -p` of its own outside any folder, like auto-tag.ts.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { claudeCommand, type ClaudeBinary } from './claude-process.ts';
import { asString, isJson } from './json.ts';
import { isProject } from './paths.ts';
import { signalTree } from './process-tree.ts';
import type { FolderReason } from '../shared/protocol.ts';

/** A folder a session may start in: its real path, its path relative to its root, whether it is a project. */
export interface Candidate { path: string; label: string; project: boolean }

/** The folder for a first message and how it was found, or null to keep the folder the launcher had. */
export type FolderPicker = (message: string, candidates: readonly Candidate[], rule?: string) => Promise<{ path: string; reason: FolderReason } | null>;

const TIME_LIMIT_MS = 30_000;
/** Enough of a long message to tell what it is about. */
const MAX_MESSAGE = 2000;
/** The most recent folders offered to Haiku. */
const MAX_CANDIDATES = 300;
/** Shorter names (api, web, test, docs) are words of their own too often to be matched in a message. */
const MIN_NAME = 5;
/** What the model answers when no folder fits. */
const NO_FOLDER = '-';

const SYSTEM_PROMPT = 'You pick the folder a coding request is about, among the folders listed after it. Answer only that ' +
  `folder's path, exactly as listed, nothing else. If none clearly fits, or you are unsure, answer ${NO_FOLDER}`;

/** The prompt with the user's rule (Preferences.autoFolderRule), which wins when it applies. */
function folderPrompt(rule: string): string {
  if (!rule) return SYSTEM_PROMPT;
  return `${SYSTEM_PROMPT}. The user's own rule for picking follows. When it applies to the request, it wins over the above; ` +
    `otherwise ignore it:\n${rule}`;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The projects whose folder name the message cites as a whole word, case ignored. */
export function matchByName(message: string, candidates: readonly Candidate[]): Candidate[] {
  return candidates.filter((candidate) => {
    const name = path.basename(candidate.label);
    if (!candidate.project || name.length < MIN_NAME) return false;
    return new RegExp(`(^|[^\\p{L}\\p{N}_-])${escaped(name)}($|[^\\p{L}\\p{N}_-])`, 'iu').test(message);
  });
}

export function buildFolderArgs(message: string, labels: readonly string[], rule = ''): string[] {
  return [
    '-p', '--no-session-persistence', '--model', 'haiku', '--output-format', 'json',
    '--setting-sources', 'project', '--strict-mcp-config', '--disable-slash-commands', '--system-prompt', folderPrompt(rule),
    '--', `Request:\n${message.slice(0, MAX_MESSAGE)}\n\nFolders:\n${labels.join('\n')}\n`,
  ];
}

/** The folder Haiku answered in the output of `claude -p --output-format json`, only when it is one of `labels`. */
export function readFolderOutput(output: string, labels: readonly string[]): string | null {
  let result: unknown;
  try { result = JSON.parse(output); } catch { return null; }
  if (!isJson(result) || result.is_error) return null;
  const answer = asString(result.result).trim();
  return labels.includes(answer) ? answer : null;
}

const realRoot = (root: string) => {
  try { return realpathSync(root); } catch { return root; }
};

/** The candidates among `directories` (most recent first), labelled relative to the root holding them. */
export function candidatesFrom(directories: readonly string[], roots: readonly string[], limit = MAX_CANDIDATES): Candidate[] {
  const realRoots = roots.map(realRoot);
  return directories.slice(0, limit).map((directory) => {
    const root = realRoots.find((candidate) => directory.startsWith(`${candidate}${path.sep}`));
    return { path: directory, label: root ? path.relative(root, directory) : path.basename(directory), project: isProject(directory) };
  });
}

function askHaiku(binary: ClaudeBinary, environment: NodeJS.ProcessEnv, message: string, labels: readonly string[], rule: string): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn(...claudeCommand(binary.path, buildFolderArgs(message, labels, rule)), { cwd: os.tmpdir(), env: environment, stdio: ['ignore', 'pipe', 'ignore'], detached: process.platform !== 'win32', windowsHide: true });
    let output = '';
    const limit = setTimeout(() => { signalTree(child.pid, 'SIGTERM'); resolve(null); }, TIME_LIMIT_MS);
    child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
    child.on('close', () => { clearTimeout(limit); resolve(readFolderOutput(output, labels)); });
    child.on('error', () => { clearTimeout(limit); resolve(null); });
  });
}

export function createFolderPicker(binary: ClaudeBinary, environment: NodeJS.ProcessEnv): FolderPicker {
  return async (message, candidates, rule = '') => {
    const cited = matchByName(message, candidates);
    if (cited.length === 1) return { path: cited[0].path, reason: 'name' };
    const offered = cited.length ? cited : candidates;
    if (!offered.length) return null;
    const answer = await askHaiku(binary, environment, message, offered.map((candidate) => candidate.label), rule);
    const picked = offered.find((candidate) => candidate.label === answer);
    return picked ? { path: picked.path, reason: 'model' } : null;
  };
}
