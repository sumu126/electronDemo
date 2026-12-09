/**
 * 开发启动器在 spawn Electron 之前就要知道沙箱是否关闭：
 * 外置盘等环境下 Chromium 可能在主进程 JS 执行前就以 0x80000003 崩溃，
 * 此时 `app.commandLine.appendSwitch('no-sandbox')`（src/main/index.ts）根本来不及执行。
 *
 * 解析与判定规则不在这里重写，直接复用 shared/config/env-parser.mjs：
 * 两边共用一份实现，重复键「后者覆盖」等语义不会再漂移。
 */
import { existsSync, readFileSync } from 'fs';
import { parseEnvContent, readSandboxEnabled } from '../src/shared/config/env-parser.mjs';

/**
 * @param {string} filePath
 * @returns {boolean}
 */
export const readSandboxDisabled = (filePath) => {
  if (!existsSync(filePath)) {
    return false;
  }

  let content;

  try {
    content = readFileSync(filePath, 'utf-8');
  } catch {
    return false;
  }

  return !readSandboxEnabled(parseEnvContent(content));
};
