import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nativeImage } from 'electron';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { WindowManager } from './window.manager';
import type { ConfigModule } from '../modules/config.module';
import type { WindowConfig } from '@shared/types';

const hoisted = vi.hoisted(() => ({
  windows: [] as any[],
  trays: [] as any[],
  openExternal: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

vi.mock('electron', () => {
  class EventHub {
    private handlers = new Map<string, Array<{ fn: (...args: any[]) => void; once: boolean }>>();

    on(event: string, fn: (...args: any[]) => void): void {
      const list = this.handlers.get(event) ?? [];
      list.push({ fn, once: false });
      this.handlers.set(event, list);
    }

    once(event: string, fn: (...args: any[]) => void): void {
      const list = this.handlers.get(event) ?? [];
      list.push({ fn, once: true });
      this.handlers.set(event, list);
    }

    emit(event: string, ...args: unknown[]): void {
      for (const entry of [...(this.handlers.get(event) ?? [])]) {
        entry.fn(...args);
        if (entry.once) {
          this.handlers.set(
            event,
            (this.handlers.get(event) ?? []).filter((item) => item !== entry),
          );
        }
      }
    }
  }

  class FakeBrowserWindow extends EventHub {
    static getAllWindows(): unknown[] {
      return hoisted.windows;
    }

    public readonly options: Record<string, unknown>;
    public readonly webContents = Object.assign(new EventHub(), {
      setWindowOpenHandler: vi.fn(),
      openDevTools: vi.fn(),
      closeDevTools: vi.fn(),
    });
    public destroyed = false;
    public show = vi.fn();
    public hide = vi.fn();
    public maximize = vi.fn();
    public isMaximized = vi.fn(() => false);
    public isDestroyed = vi.fn(() => this.destroyed);
    public getNormalBounds = vi.fn(() => ({ x: 10, y: 20, width: 1000, height: 700 }));
    public loadFile = vi.fn();
    public loadURL = vi.fn();

    constructor(options: Record<string, unknown>) {
      super();
      this.options = options;
      hoisted.windows.push(this);
    }
  }

  class FakeTray extends EventHub {
    public setToolTip = vi.fn();
    public setContextMenu = vi.fn();
    public destroy = vi.fn();
    public displayBalloon = vi.fn();

    constructor(public readonly image: unknown) {
      super();
      hoisted.trays.push(this);
    }
  }

  return {
    BrowserWindow: FakeBrowserWindow,
    Tray: FakeTray,
    screen: {
      getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }),
      getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1920, height: 1080 } }],
    },
    Menu: { buildFromTemplate: vi.fn(() => ({})), setApplicationMenu: vi.fn() },
    nativeImage: { createFromPath: vi.fn(() => ({ isEmpty: () => false })) },
    nativeTheme: { shouldUseDarkColors: false },
    app: {
      getAppPath: () => process.cwd(),
      getName: () => 'test-app',
      getVersion: () => '1.0.0',
    },
    shell: { openExternal: hoisted.openExternal },
  };
});

vi.mock('../utils/app-logger', () => ({
  getLogger: () => hoisted.logger,
}));

type FakeWindow = {
  options: Record<string, unknown>;
  webContents: {
    emit: (event: string, ...args: unknown[]) => void;
    setWindowOpenHandler: ReturnType<typeof vi.fn>;
    closeDevTools: ReturnType<typeof vi.fn>;
  };
  show: ReturnType<typeof vi.fn>;
  hide: ReturnType<typeof vi.fn>;
  maximize: ReturnType<typeof vi.fn>;
  isMaximized: ReturnType<typeof vi.fn>;
  getNormalBounds: ReturnType<typeof vi.fn>;
  loadFile: ReturnType<typeof vi.fn>;
  loadURL: ReturnType<typeof vi.fn>;
  emit: (event: string, ...args: unknown[]) => void;
};

interface ConfigOptions {
  window?: WindowConfig;
  theme?: 'light' | 'dark' | 'auto';
  developerTools?: boolean;
  balloon?: boolean;
  sandboxEnabled?: boolean;
}

const createConfig = (options: ConfigOptions = {}) => ({
  getValue: vi.fn((key: string) => {
    switch (key) {
      case 'window':
        return options.window ?? { width: 1000, height: 700, x: 100, y: 100, maximized: false };
      case 'theme':
        return options.theme ?? 'light';
      case 'language':
        return 'zh-CN';
      case 'features.developerTools':
        return options.developerTools ?? false;
      case 'tray.balloonNotificationEnabled':
        return options.balloon ?? false;
      case 'security.sandboxEnabled':
        return options.sandboxEnabled ?? true;
      default:
        return undefined;
    }
  }),
});

const createManager = (config: ReturnType<typeof createConfig>) => {
  const manager = new WindowManager();
  manager.setConfigModule(config as unknown as ConfigModule);
  const window = manager.createMainWindow() as unknown as FakeWindow;
  return { manager, window };
};

beforeEach(() => {
  hoisted.windows.length = 0;
  hoisted.trays.length = 0;
  hoisted.openExternal.mockClear();
  hoisted.logger.info.mockClear();
  hoisted.logger.warn.mockClear();
  hoisted.logger.error.mockClear();
  vi.mocked(nativeImage.createFromPath).mockReturnValue({ isEmpty: () => false } as never);
  // Node 测试环境没有 Electron 注入的这两个值，补成打包态
  Object.defineProperty(process, 'defaultApp', { configurable: true, value: false });
  Object.defineProperty(process, 'resourcesPath', { configurable: true, value: process.cwd() });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('WindowManager 窗口事件', () => {
  it('首帧就绪后显示窗口，最大化状态按配置恢复', () => {
    const config = createConfig({ window: { width: 1000, height: 700, maximized: true } });
    const { window } = createManager(config);

    window.emit('ready-to-show');

    expect(window.maximize).toHaveBeenCalled();
    expect(window.show).toHaveBeenCalled();
    expect(window.options.width).toBe(1000);
    expect(window.options.backgroundColor).toBe('#f5f5f5');
    expect(window.options.webPreferences).toMatchObject({ sandbox: true });
  });

  it('配置关闭沙箱时 webPreferences.sandbox 为 false', () => {
    const { window } = createManager(createConfig({ sandboxEnabled: false }));

    expect(window.options.webPreferences).toMatchObject({ sandbox: false });
  });

  it('加载失败时兜底显示窗口', () => {
    const { window } = createManager(createConfig());

    window.webContents.emit('did-fail-load');

    expect(window.show).toHaveBeenCalled();
  });

  it('关闭时藏到托盘并阻止默认关闭', () => {
    const { window } = createManager(createConfig());
    const event = { preventDefault: vi.fn() };

    window.emit('close', event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(window.hide).toHaveBeenCalled();
    expect(hoisted.trays).toHaveLength(1);
  });

  it('默认只在本次运行第一次关闭时显示托盘通知', () => {
    const { window } = createManager(createConfig({ balloon: false }));

    window.emit('close', { preventDefault: vi.fn() });
    window.emit('close', { preventDefault: vi.fn() });

    expect(hoisted.trays[0].displayBalloon).toHaveBeenCalledTimes(1);
  });

  it('配置开启 balloon 时每次关闭都显示通知', () => {
    const { window } = createManager(createConfig({ balloon: true }));

    window.emit('close', { preventDefault: vi.fn() });
    window.emit('close', { preventDefault: vi.fn() });

    expect(hoisted.trays[0].displayBalloon).toHaveBeenCalledTimes(2);
  });

  it('退出流程中不再拦截关闭', () => {
    const { manager, window } = createManager(createConfig());
    const event = { preventDefault: vi.fn() };

    manager.markQuitting();
    window.emit('close', event);

    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('托盘图标不可解码时允许直接关闭，避免窗口藏起来无法唤回', () => {
    vi.mocked(nativeImage.createFromPath).mockReturnValue({ isEmpty: () => true } as never);
    const { window } = createManager(createConfig());
    const event = { preventDefault: vi.fn() };

    window.emit('close', event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(hoisted.trays).toHaveLength(0);
  });

  it('渲染进程崩溃时落 error 日志', () => {
    const { window } = createManager(createConfig());

    window.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 });

    expect(hoisted.logger.error).toHaveBeenCalledWith('Renderer process gone', {
      reason: 'crashed',
      exitCode: 1,
    });
  });

  it('生产态只放行应用 dist 目录内的 file:// 页面', () => {
    const { window } = createManager(createConfig());
    const blockedExternal = { preventDefault: vi.fn() };
    const blockedLocal = { preventDefault: vi.fn() };
    const allowed = { preventDefault: vi.fn() };
    const appRoot = join(process.cwd(), 'dist');

    window.webContents.emit('will-navigate', blockedExternal, 'https://evil.example.com/');
    window.webContents.emit(
      'will-navigate',
      blockedLocal,
      pathToFileURL(join(process.cwd(), 'secret.html')).href,
    );
    window.webContents.emit(
      'will-navigate',
      allowed,
      pathToFileURL(join(appRoot, 'index.html')).href,
    );

    expect(blockedExternal.preventDefault).toHaveBeenCalled();
    expect(blockedLocal.preventDefault).toHaveBeenCalled();
    expect(allowed.preventDefault).not.toHaveBeenCalled();
  });

  it('开发态只放行 Vite 服务来源', () => {
    Object.defineProperty(process, 'defaultApp', { configurable: true, value: true });
    const { window } = createManager(createConfig());
    const allowed = { preventDefault: vi.fn() };
    const blocked = { preventDefault: vi.fn() };

    window.webContents.emit('will-navigate', allowed, 'http://localhost:5173/#/foo');
    window.webContents.emit('will-navigate', blocked, 'http://localhost:5174/');

    expect(allowed.preventDefault).not.toHaveBeenCalled();
    expect(blocked.preventDefault).toHaveBeenCalled();
  });

  it('新窗口一律拒绝，仅 https 外链交给系统浏览器', () => {
    const { window } = createManager(createConfig());
    const handler = window.webContents.setWindowOpenHandler.mock.calls[0][0] as (input: {
      url: string;
    }) => { action: string };

    expect(handler({ url: 'https://example.com' })).toEqual({ action: 'deny' });
    expect(hoisted.openExternal).toHaveBeenCalledWith('https://example.com');

    expect(handler({ url: 'http://example.com' })).toEqual({ action: 'deny' });
    expect(hoisted.openExternal).toHaveBeenCalledTimes(1);
  });

  it('生产态拦截 DevTools 快捷键并关闭已打开的 DevTools', () => {
    const { window } = createManager(createConfig());
    const event = { preventDefault: vi.fn() };

    window.webContents.emit('before-input-event', event, { key: 'F12' });
    expect(event.preventDefault).toHaveBeenCalled();

    window.webContents.emit('devtools-opened');
    expect(window.webContents.closeDevTools).toHaveBeenCalled();
  });

  it('配置允许开发者工具时不注册拦截', () => {
    const { window } = createManager(createConfig({ developerTools: true }));
    const event = { preventDefault: vi.fn() };

    window.webContents.emit('before-input-event', event, { key: 'F12' });
    window.webContents.emit('devtools-opened');

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(window.webContents.closeDevTools).not.toHaveBeenCalled();
  });
});
