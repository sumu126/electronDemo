import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LogReportHandler } from './log.handler';

const log = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() }));

vi.mock('../utils/app-logger', () => ({ getLogger: () => log }));

// 事件对象在 handler 里没被用到，给个空壳即可
const event = {} as never;

beforeEach(() => {
  log.info.mockReset();
  log.warn.mockReset();
  log.error.mockReset();
});

describe('LogReportHandler', () => {
  it('把上报写入主进程日志，并加上来源前缀', async () => {
    const handler = new LogReportHandler();

    await handler.report(event, 'error', 'boom', { module: 'HomeView' });

    // meta 先序列化再交给 logger：落盘格式与之前一致，但可被截断
    expect(log.error).toHaveBeenCalledWith('[renderer] boom', '{"module":"HomeView"}');
  });

  it('非法级别降级为 info，避免写入不存在的日志方法', async () => {
    const handler = new LogReportHandler();

    await handler.report(event, 'debug' as never, 'weird');

    expect(log.info).toHaveBeenCalledWith('[renderer] weird', undefined);
    expect(log.error).not.toHaveBeenCalled();
  });

  it('截断超长消息，避免渲染端把日志写爆', async () => {
    const handler = new LogReportHandler();

    await handler.report(event, 'info', 'x'.repeat(5000));

    const [message] = log.info.mock.calls[0];
    expect(message.length).toBeLessThanOrEqual(2000 + '[renderer] '.length);
  });

  it('截断超长 meta，避免渲染端用大对象撑大日志', async () => {
    const handler = new LogReportHandler();

    await handler.report(event, 'info', 'ok', { payload: 'y'.repeat(5000) });

    const [, meta] = log.info.mock.calls[0];
    expect(typeof meta).toBe('string');
    expect(meta.length).toBeLessThanOrEqual(2000 + '…[truncated]'.length);
    expect(meta).toContain('[truncated]');
  });

  it('meta 含 JSON 不支持的值时不抛错', async () => {
    const handler = new LogReportHandler();

    await expect(handler.report(event, 'info', 'ok', { big: BigInt(1) })).resolves.toBeUndefined();
    expect(log.info).toHaveBeenCalledWith('[renderer] ok', '[object Object]');
  });

  it('滑动窗口限流：超出配额的上报被丢弃并告警一次', async () => {
    const handler = new LogReportHandler();

    for (let index = 0; index < 60; index += 1) {
      await handler.report(event, 'info', `line-${index}`);
    }

    expect(log.info).toHaveBeenCalledTimes(50);
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0][0]).toContain('rate limit');
  });
});
