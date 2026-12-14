import type { AutoFolderChoice, SessionOptions } from '../../shared/protocol.ts';

/** What the launcher knows when a session starts: whether the user chose its folder in some way, and its first message. */
export interface LaunchFolderInput { autoSetting: boolean; folderTyped: string; headerProject: string; resuming: boolean; message: string }

/** Lets the server pick the folder from the first message (Preferences.autoFolder) when the user chose none. */
export function launchFolderOptions(input: LaunchFolderInput): { autoFolder?: true } {
  const chosen = input.folderTyped.trim() || input.headerProject || input.resuming;
  return input.autoSetting && !chosen && input.message.trim() ? { autoFolder: true } : {};
}

/**
 * The options sent again once the user answered the trust dialog of `cwd`. A folder picked automatically is not picked
 * again: either the user goes on in it (marked as picked that way), or back to the folder the launcher had.
 */
export function trustAnswer(options: SessionOptions, cwd: string, auto: AutoFolderChoice | undefined, choice: 'folder' | 'restricted' | 'fallback'): SessionOptions {
  if (!auto) return { ...options, trust: choice === 'fallback' ? 'restricted' : choice };
  const { autoFolder: _picked, trust: _trust, ...rest } = options;
  if (choice === 'fallback') return { ...rest, cwd: auto.fallback };
  return { ...rest, cwd, trust: choice, autoChosen: auto.reason };
}
