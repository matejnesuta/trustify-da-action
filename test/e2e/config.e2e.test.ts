import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as core from '@actions/core';
import { loadConfig } from '../../src/config.js';

// Tests the real resolveConfig pipeline — resolveConfig is intentionally NOT
// mocked so the actual file-discovery and env-var merge logic runs. No backend
// is required; these tests only exercise the filesystem and config layers.
vi.mock('@actions/core');

function mockInputs(inputs: Record<string, string> = {}) {
  vi.mocked(core.getInput).mockImplementation((name: string) => inputs[name] ?? '');
}

describe('config loading integration (sources and providers filtering)', () => {
  let dir: string;

  beforeEach(async () => {
    vi.clearAllMocks();
    dir = await mkdtemp(join(tmpdir(), 'trustify-da-cfg-'));
    mockInputs({ mode: 'check' });
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
    delete process.env.TRUSTIFY_DA_SOURCES;
    delete process.env.TRUSTIFY_DA_PROVIDERS;
  });

  describe('.trustify-da.yml', () => {
    it('picks up sources from config file', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'sources:\n  - osv\n  - snyk\n');

      const config = await loadConfig(dir);

      expect(config.sources).toEqual(['osv', 'snyk']);
    });

    it('picks up providers from config file', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'providers:\n  - osv\n  - snyk\n');

      const config = await loadConfig(dir);

      expect(config.providers).toEqual(['osv', 'snyk']);
    });

    it('leaves sources and providers empty when the file has neither', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'backend-url: https://example.com\n');

      const config = await loadConfig(dir);

      expect(config.sources).toEqual([]);
      expect(config.providers).toEqual([]);
    });
  });

  describe('environment variables', () => {
    it('TRUSTIFY_DA_SOURCES sets sources', async () => {
      process.env.TRUSTIFY_DA_SOURCES = 'osv';

      const config = await loadConfig(dir);

      expect(config.sources).toEqual(['osv']);
    });

    it('TRUSTIFY_DA_PROVIDERS sets providers', async () => {
      process.env.TRUSTIFY_DA_PROVIDERS = 'osv';

      const config = await loadConfig(dir);

      expect(config.providers).toEqual(['osv']);
    });

    it('TRUSTIFY_DA_SOURCES overrides sources in .trustify-da.yml', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'sources:\n  - file-source\n');
      process.env.TRUSTIFY_DA_SOURCES = 'env-source';

      const config = await loadConfig(dir);

      expect(config.sources).toEqual(['env-source']);
    });

    it('TRUSTIFY_DA_PROVIDERS overrides providers in .trustify-da.yml', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'providers:\n  - file-provider\n');
      process.env.TRUSTIFY_DA_PROVIDERS = 'env-provider';

      const config = await loadConfig(dir);

      expect(config.providers).toEqual(['env-provider']);
    });
  });

  describe('precedence: action input > env var > .trustify-da.yml', () => {
    it('action input sources override TRUSTIFY_DA_SOURCES', async () => {
      process.env.TRUSTIFY_DA_SOURCES = 'env-source';
      mockInputs({ mode: 'check', sources: 'input-source' });

      const config = await loadConfig(dir);

      expect(config.sources).toEqual(['input-source']);
    });

    it('action input sources override .trustify-da.yml sources', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'sources:\n  - file-source\n');
      mockInputs({ mode: 'check', sources: 'input-source' });

      const config = await loadConfig(dir);

      expect(config.sources).toEqual(['input-source']);
    });

    it('action input providers override TRUSTIFY_DA_PROVIDERS', async () => {
      process.env.TRUSTIFY_DA_PROVIDERS = 'env-provider';
      mockInputs({ mode: 'check', providers: 'input-provider' });

      const config = await loadConfig(dir);

      expect(config.providers).toEqual(['input-provider']);
    });

    it('action input providers override .trustify-da.yml providers', async () => {
      await writeFile(join(dir, '.trustify-da.yml'), 'providers:\n  - file-provider\n');
      mockInputs({ mode: 'check', providers: 'input-provider' });

      const config = await loadConfig(dir);

      expect(config.providers).toEqual(['input-provider']);
    });
  });
});
