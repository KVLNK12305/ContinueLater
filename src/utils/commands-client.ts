import type { Command, CommandResult } from '../background/commands';

/**
 * Send a change request to the background, which owns all writes to items and stats.
 * Falls back to running it in-page when there is no extension runtime (tests, `vite dev`).
 */
export async function sendCommand(command: Command): Promise<CommandResult> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime.sendMessage) {
    try {
      const res = (await chrome.runtime.sendMessage({ type: 'COMMAND', command })) as CommandResult | undefined;
      return res ?? { ok: false, error: 'The extension background did not respond.' };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
  const { getLocalCommandHandler } = await import('../background/commands');
  return getLocalCommandHandler()(command);
}
