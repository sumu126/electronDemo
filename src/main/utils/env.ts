import { existsSync, readFileSync } from 'fs';
import { isAbsolute, join, resolve } from 'path';
import { parseEnvContent, readSandboxEnabled } from '../../shared/config/env-parser.mjs';

export type ProjectEnv = Record<string, string>;

// 解析与沙箱判定只有一份实现：开发启动器由 node 直接运行、无法 import TypeScript，
// 所以唯一实现放在 shared/config/env-parser.mjs，这里只作为主进程侧的出口。
export { parseEnvContent, readSandboxEnabled };

// 构建期由 vite.config.mts 注入（define）；测试/非构建环境下不存在
declare const __PROJECT_ENV__: ProjectEnv | undefined;

/**
 * 开发态返回项目根目录的 .env 路径，供运行时热调；
 * 打包态返回 null —— .env 已在构建期注入产物，安装包里没有这个文件。
 * 测试/排障可用 ELECTRON_ENV_FILE 覆盖。
 */
export function resolveEnvPath(): string | null {
  const override = process.env.ELECTRON_ENV_FILE;

  if (override) {
    return isAbsolute(override) ? override : resolve(override);
  }

  if (process.defaultApp) {
    return join(process.cwd(), '.env');
  }

  return null;
}

/** 打包态读取构建期注入的配置；未注入时回退空对象（全部走代码默认值） */
const readBakedEnv = (): ProjectEnv => {
  if (typeof __PROJECT_ENV__ === 'undefined') {
    return {};
  }

  return __PROJECT_ENV__ ?? {};
};

export function loadProjectEnv(): ProjectEnv {
  const envPath = resolveEnvPath();

  if (envPath === null) {
    return readBakedEnv();
  }

  if (!existsSync(envPath)) {
    return {};
  }

  try {
    return parseEnvContent(readFileSync(envPath, 'utf-8'));
  } catch {
    return {};
  }
}
