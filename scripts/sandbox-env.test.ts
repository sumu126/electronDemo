import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { readSandboxDisabled } from './sandbox-env.mjs';

let tempDir: string | null = null;

// Windows 上临时目录的句柄释放会延迟（e2e / smoke 里已踩过），删除失败时重试几次
const removeDirWithRetry = async (dir: string, attempts = 5): Promise<void> => {
  for (let index = 0; index < attempts; index += 1) {
    try {
      rmSync(dir, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
};

const writeEnv = (content: string): string => {
  tempDir = mkdtempSync(join(tmpdir(), 'sandbox-env-'));
  const filePath = join(tempDir, '.env');
  writeFileSync(filePath, content, 'utf-8');
  return filePath;
};

afterEach(async () => {
  if (tempDir) {
    await removeDirWithRetry(tempDir);
    tempDir = null;
  }
});

describe('readSandboxDisabled', () => {
  it('同一键重复赋值时以最后一次为准，与 parseEnvContent 保持一致', () => {
    const filePath = writeEnv('SECURITY_SANDBOX_ENABLED=false\nSECURITY_SANDBOX_ENABLED=true\n');

    expect(readSandboxDisabled(filePath)).toBe(false);
  });

  it('最后一次为关闭值时判定为关闭', () => {
    const filePath = writeEnv('SECURITY_SANDBOX_ENABLED=true\nSECURITY_SANDBOX_ENABLED=false\n');

    expect(readSandboxDisabled(filePath)).toBe(true);
  });

  it('最后一次为空值时回到沙箱开启，与主进程一致', () => {
    const filePath = writeEnv('SECURITY_SANDBOX_ENABLED=false\nSECURITY_SANDBOX_ENABLED=\n');

    expect(readSandboxDisabled(filePath)).toBe(false);
  });

  it('支持双引号值与行内注释', () => {
    const filePath = writeEnv('SECURITY_SANDBOX_ENABLED="false" # 外置盘\n');

    expect(readSandboxDisabled(filePath)).toBe(true);
  });

  it('文件不存在时按沙箱开启处理', () => {
    expect(readSandboxDisabled(join(tmpdir(), 'missing-sandbox-env', '.env'))).toBe(false);
  });
});
