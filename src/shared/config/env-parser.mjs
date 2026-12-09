/**
 * `.env` 解析与沙箱判定的**唯一实现**，三处共用，避免规则漂移：
 * 1. 主进程启动链路（`src/main/utils/env.ts` 重新导出）
 * 2. 构建期注入（`vite.config.mts` 读取 `.env` 后 `define` 进主进程产物）
 * 3. 开发启动器（`scripts/sandbox-env.mjs`，在 spawn Electron 之前判定 `--no-sandbox`）
 *
 * 必须是 `.mjs` 而不是 `.ts`：`scripts/dev.mjs` 由 node 直接运行，无法 import TypeScript。
 */

/** @typedef {Record<string, string>} ProjectEnv */

const SANDBOX_DISABLED_VALUES = ['false', '0', 'no', 'off'];

/**
 * 解析 .env：支持空行、# 注释、export 前缀、单/双引号。
 * 只做项目配置需要的简单语法，不引入 dotenv 依赖。
 * 同一键重复赋值时以**最后一次**为准。
 * @param {string} content
 * @returns {ProjectEnv}
 */
export function parseEnvContent(content) {
  /** @type {ProjectEnv} */
  const env = {};

  for (const rawLine of content.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const line = rawLine.trim();

    if (!line || line.startsWith('#')) {
      continue;
    }

    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);

    if (!match) {
      continue;
    }

    const [, key, rawValue] = match;
    let value = rawValue.trim();

    if (value.startsWith('"') || value.startsWith("'")) {
      // 引号值允许后面跟行内注释：THEME="dark" # 深色
      const quote = value[0];
      const closingIndex = value.indexOf(quote, 1);
      value = closingIndex > 0 ? value.slice(1, closingIndex) : value.slice(1);
    } else {
      const commentIndex = value.indexOf(' #');
      if (commentIndex >= 0) {
        value = value.slice(0, commentIndex).trim();
      }
    }

    env[key] = value;
  }

  return env;
}

/**
 * 只有显式 false / 0 / no / off 才关闭沙箱；缺省、空值、异常值都保持开启。
 * @param {ProjectEnv} env
 * @returns {boolean}
 */
export function readSandboxEnabled(env) {
  const value = env.SECURITY_SANDBOX_ENABLED?.trim().toLowerCase();

  return !(value && SANDBOX_DISABLED_VALUES.includes(value));
}
