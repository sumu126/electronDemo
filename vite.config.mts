import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import { existsSync, readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { builtinModules } from 'module';
import { parseEnvContent } from './src/main/utils/env';

const rootDir = dirname(fileURLToPath(import.meta.url));

// .env 是构建期配置：打包时把值注入主进程产物，安装包里不再分发这个文件。
// 读取失败只警告，构建继续（值会回退到代码默认值）。
const projectEnvPath = join(rootDir, '.env');
let projectEnv: Record<string, string> = {};

try {
  if (existsSync(projectEnvPath)) {
    projectEnv = parseEnvContent(readFileSync(projectEnvPath, 'utf-8'));
  }
} catch (error) {
  console.warn(`[vite] failed to read .env for build-time injection: ${String(error)}`);
}

// 只在开发服务器上放行 Vite 的 HMR WebSocket；构建产物保持 connect-src 'self'
const devCspPlugin: Plugin = {
  name: 'dev-csp-websocket',
  apply: 'serve',
  transformIndexHtml(html: string): string {
    return html.replace("connect-src 'self'", "connect-src 'self' ws://localhost:5173");
  },
};

// 渲染进程配置
const rendererConfig = defineConfig({
  plugins: [vue(), devCspPlugin],
  resolve: {
    alias: {
      '@': join(rootDir, 'src/renderer'),
      '@shared': join(rootDir, 'src/shared'),
      '@main': join(rootDir, 'src/main'),
      '@preload': join(rootDir, 'src/preload'),
    },
  },
  base: './',
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rollupOptions: {
      output: {
        // 框架层依赖单独成块：业务代码改动时这几块的 hash 不变，便于命中缓存
        // Vite 8（rolldown）要求 manualChunks 为函数形式
        manualChunks: (id: string) => {
          if (/[\\/]node_modules[\\/](vue|vue-router|pinia|@vue)[\\/]/.test(id)) {
            return 'vendor';
          }
          return undefined;
        },
      },
    },
  },
});

// 主进程配置
const mainConfig = defineConfig({
  define: {
    // 构建期注入：打包后没有 .env 文件，但值仍在 main.cjs 里生效
    __PROJECT_ENV__: JSON.stringify(projectEnv),
  },
  resolve: {
    alias: {
      '@shared': join(rootDir, 'src/shared'),
      '@main': join(rootDir, 'src/main'),
      '@preload': join(rootDir, 'src/preload'),
    },
  },
  build: {
    // 主进程跑在 Node 环境：必须走 SSR 构建，否则 Vite 会把 `process.env` 替换成 {}
    // （表现为代码里 process.env.XXX 永远是 undefined，而且不报错）
    ssr: true,
    rollupOptions: {
      external: ['electron', ...builtinModules, ...builtinModules.map((m) => `node:${m}`)],
      input: {
        main: join(rootDir, 'src/main/index.ts'),
        preload: join(rootDir, 'src/preload/index.ts'),
      },
      output: {
        format: 'cjs',
        entryFileNames: '[name].cjs',
      },
    },
    outDir: 'dist-electron',
    emptyOutDir: true,
  },
});

// 合并配置
export default ({ mode }: { mode: string }) => {
  if (mode === 'electron') {
    return mainConfig;
  }
  return rendererConfig;
};
