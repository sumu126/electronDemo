import { IpcMainInvokeEvent } from 'electron';
import { getLogger } from '../utils/app-logger';

type Level = 'info' | 'warn' | 'error';

const LEVELS: readonly Level[] = ['info', 'warn', 'error'];
const RATE_WINDOW_MS = 10_000;
const MAX_REPORTS_PER_WINDOW = 50;
const MAX_MESSAGE_LENGTH = 2000;
const MAX_META_LENGTH = 2000;

/**
 * meta 同样来自渲染进程，可能是任意可结构化克隆的值。
 * 与 message 一样先序列化再截断：限流只管条数，不管单条体积，
 * 不截断时长对象仍会把 main.log 撑大。
 */
const truncateMeta = (meta: string | Record<string, unknown> | undefined): string | undefined => {
  if (meta === undefined) {
    return undefined;
  }

  let serialized: string;

  if (typeof meta === 'string') {
    serialized = meta;
  } else {
    try {
      serialized = JSON.stringify(meta);
    } catch {
      // IPC 允许传 BigInt 等 JSON 不支持的值，退回 String 形式
      serialized = String(meta);
    }
  }

  return serialized.length > MAX_META_LENGTH
    ? `${serialized.slice(0, MAX_META_LENGTH)}…[truncated]`
    : serialized;
};

/**
 * 渲染进程日志上报：把 DevTools 里的异常也写进 main.log。
 *
 * 通道对渲染进程开放，因此这里必须自我约束：
 * - 只接受声明过的级别，级别非法时降级为 info
 * - 单条消息截断，避免超长字符串写爆日志
 * - 滑动窗口限流，防止异常循环刷盘
 */
export class LogReportHandler {
  private timestamps: number[] = [];
  private dropped = 0;

  async report(
    _event: IpcMainInvokeEvent,
    level: Level,
    message: string,
    meta?: string | Record<string, unknown>,
  ): Promise<void> {
    if (!this.accept()) {
      this.dropped += 1;

      // 每丢弃 50 条提示一次，免得告警本身把日志刷满
      if (this.dropped % 50 === 1) {
        getLogger().warn(`Renderer log rate limit reached, dropped ${this.dropped} entries`);
      }

      return;
    }

    const safeLevel: Level = LEVELS.includes(level) ? level : 'info';
    const safeMessage = String(message ?? '').slice(0, MAX_MESSAGE_LENGTH);

    getLogger()[safeLevel](`[renderer] ${safeMessage}`, truncateMeta(meta));
  }

  private accept(): boolean {
    const now = Date.now();
    this.timestamps = this.timestamps.filter((timestamp) => now - timestamp < RATE_WINDOW_MS);

    if (this.timestamps.length >= MAX_REPORTS_PER_WINDOW) {
      return false;
    }

    this.timestamps.push(now);
    return true;
  }
}
