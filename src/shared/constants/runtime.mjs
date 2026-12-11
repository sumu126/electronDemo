/**
 * 主进程、构建配置与 Node 脚本共用的运行时常量。
 * 必须是 .mjs：scripts/*.mjs 由 node 直接运行，无法 import TypeScript。
 */

/** 单实例锁获取失败时的退出码，开发启动器与 smoke 据此区分「已有实例」和普通退出 */
export const SECOND_INSTANCE_EXIT_CODE = 21;

/** Vite 开发服务器端口 */
export const DEV_SERVER_PORT = 5173;
export const DEV_SERVER_URL = `http://localhost:${DEV_SERVER_PORT}`;
export const DEV_SERVER_ORIGIN = new URL(DEV_SERVER_URL).origin;
/** 开发态 CSP 需要放行的 HMR WebSocket 地址 */
export const DEV_SERVER_WS_URL = `ws://localhost:${DEV_SERVER_PORT}`;
