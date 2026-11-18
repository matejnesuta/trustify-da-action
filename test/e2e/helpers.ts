import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * Creates a fresh throwaway workspace and wires up the GitHub Actions
 * environment files. Returns the workspace path and a function that reads
 * the outputs set during the run.
 *
 * Call this in beforeAll/beforeEach; call readOutputs() after the mode runs.
 */
export async function setupWorkspace(prefix: string): Promise<{
  workspace: string;
  outputFile: string;
  summaryFile: string;
  readOutputs: () => Promise<Map<string, string>>;
}> {
  const workspace = await mkdtemp(join(tmpdir(), `trustify-da-e2e-${prefix}-`));
  const outputFile = join(workspace, '.github-output');
  const summaryFile = join(workspace, '.github-step-summary');
  await writeFile(outputFile, '');
  await writeFile(summaryFile, '');

  process.env.GITHUB_WORKSPACE = workspace;
  process.env.GITHUB_OUTPUT = outputFile;
  process.env.GITHUB_STEP_SUMMARY = summaryFile;

  return {
    workspace,
    outputFile,
    summaryFile,
    readOutputs: () => parseOutputFile(outputFile),
  };
}

/**
 * Parses a GITHUB_OUTPUT file written by @actions/core setOutput().
 * The format is the multi-line delimiter form used since @actions/core v1.9:
 *
 *   key<<ghadelimiter_UUID
 *   value
 *   ghadelimiter_UUID
 */
async function parseOutputFile(filePath: string): Promise<Map<string, string>> {
  const content = await readFile(filePath, 'utf8');
  const outputs = new Map<string, string>();
  const lines = content.split('\n');
  let i = 0;
  while (i < lines.length) {
    const delimIdx = lines[i].indexOf('<<');
    if (delimIdx !== -1) {
      const key = lines[i].slice(0, delimIdx);
      const delimiter = lines[i].slice(delimIdx + 2);
      i++;
      const valueLines: string[] = [];
      while (i < lines.length && lines[i] !== delimiter) {
        valueLines.push(lines[i]);
        i++;
      }
      outputs.set(key, valueLines.join('\n'));
    }
    i++;
  }
  return outputs;
}
