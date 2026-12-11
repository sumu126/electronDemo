import { defineStore } from 'pinia';
import { ref } from 'vue';
import { createDefaultConfig } from '@shared/config/defaults';
import type { AppConfig } from '@shared/types';

const getByPath = (source: unknown, keyPath: string): unknown =>
  keyPath.split('.').reduce<unknown>((current, key) => {
    if (current && typeof current === 'object') {
      return (current as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);

/**
 * 配置的渲染进程唯一数据源。
 * .env 是唯一来源，主进程只读；这里不再提供 updateConfig / setValue。
 */
export const useConfigStore = defineStore('config', () => {
  const config = ref<AppConfig>(createDefaultConfig());
  const loaded = ref(false);
  const loading = ref(false);
  const error = ref<string | null>(null);
  // 加载中的重复调用复用同一个请求：直接返回会让 await 提前通过，调用方拿到的还是默认值
  let pending: Promise<void> | null = null;

  const load = async (): Promise<void> => {
    loading.value = true;
    error.value = null;

    try {
      config.value = await window.electronAPI.invoke('config:get');
      loaded.value = true;
    } catch (err) {
      error.value = err instanceof Error ? err.message : '获取配置失败';
    } finally {
      loading.value = false;
      pending = null;
    }
  };

  const ensureLoaded = (): Promise<void> => {
    if (loaded.value) {
      return Promise.resolve();
    }

    if (pending === null) {
      pending = load();
    }

    return pending;
  };

  const getValue = <T>(keyPath: string): T | undefined =>
    getByPath(config.value, keyPath) as T | undefined;

  return {
    config,
    loaded,
    loading,
    error,
    ensureLoaded,
    getValue,
  };
});
