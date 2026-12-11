/**
 * @vitest-environment jsdom
 */
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultConfig } from '@shared/config/defaults';
import type { SystemInfo } from '@shared/types';
import HomeView from './HomeView.vue';

const invoke = vi.fn();

const systemInfo: SystemInfo = {
  platform: 'win32',
  arch: 'x64',
  release: '10.0.26100',
  totalMem: 16 * 1024 * 1024 * 1024,
  freeMem: 8 * 1024 * 1024 * 1024,
  userInfo: {
    username: 'tester',
    homeDir: 'C:\\Users\\tester',
    osVersion: 'Windows 11',
  },
};

const mountHome = (config = createDefaultConfig({ appName: 'Demo', language: 'en-US' })) => {
  invoke.mockImplementation(async (channel: string) => {
    switch (channel) {
      case 'config:get':
        return config;
      case 'system:info':
        return systemInfo;
      case 'ping':
        return 'pong';
      default:
        return undefined;
    }
  });

  return mount(HomeView, { global: { plugins: [createPinia()] } });
};

beforeEach(() => {
  setActivePinia(createPinia());
  invoke.mockReset();
  Object.defineProperty(window, 'electronAPI', {
    configurable: true,
    value: { invoke },
  });
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('HomeView', () => {
  it('按配置与语言渲染标题', async () => {
    const wrapper = mountHome();
    await flushPromises();

    expect(invoke).toHaveBeenCalledWith('config:get');
    expect(wrapper.text()).toContain('Demo Framework');

    wrapper.unmount();
  });

  it('获取系统信息并展示返回内容', async () => {
    const wrapper = mountHome();
    await flushPromises();

    await wrapper.find('.btn-secondary').trigger('click');
    await flushPromises();

    expect(invoke).toHaveBeenCalledWith('system:info');
    expect(wrapper.text()).toContain('win32');

    wrapper.unmount();
  });

  it('调试面板可展开并测试后端通信', async () => {
    const wrapper = mountHome();
    await flushPromises();

    await wrapper.find('.btn-primary').trigger('click');
    expect(wrapper.text()).toContain('Test IPC');

    await wrapper.find('.btn-info').trigger('click');
    await flushPromises();

    expect(invoke).toHaveBeenCalledWith('ping');
    expect(wrapper.text()).toContain('pong');

    wrapper.unmount();
  });

  it('点击配置按钮打开只读配置面板', async () => {
    const wrapper = mountHome();
    await flushPromises();

    await wrapper.find('.btn-success').trigger('click');
    await flushPromises();

    expect(document.body.querySelector('.config-panel')).not.toBeNull();
    expect(document.body.textContent).toContain('Application settings');

    wrapper.unmount();
  });
});
