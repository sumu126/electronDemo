#!/usr/bin/env node

// .env 是构建期配置：构建前保证它存在（缺失时从 .env.example 复制），
// 由 vite.config.mts 注入主进程产物；安装包里不会分发 .env
import './scripts/ensure-env.mjs';
import { build } from 'vite';
import { rm, mkdir } from 'fs/promises';
import { join } from 'path';
import { readSandboxDisabled } from './scripts/sandbox-env.mjs';

// 与主进程一致：ELECTRON_ENV_FILE 可覆盖配置路径
const envFilePath = process.env.ELECTRON_ENV_FILE || join(process.cwd(), '.env');

async function buildMain() {
  console.log('Building main process...');
  await build({
    configFile: './vite.config.mts',
    mode: 'electron',
  });
  console.log('Main process built successfully!');
}

async function buildRenderer() {
  console.log('Building renderer process...');
  await build({
    configFile: './vite.config.mts',
    mode: 'web',
  });
  console.log('Renderer process built successfully!');
}

async function copyAssets() {
  console.log('Copying assets...');
  // 如果有资源文件需要复制，可以在这里添加逻辑
  console.log('Assets copied successfully!');
}

async function main() {
  try {
    // 构建期配置会原样注入产物：本机调试用的「关闭沙箱」不能被静默带进发布包
    if (readSandboxDisabled(envFilePath)) {
      console.warn(
        '[build] 警告：SECURITY_SANDBOX_ENABLED=false 会随构建注入产物，发布后终端用户将在关闭 Chromium 沙箱的状态下运行。',
      );
    }

    // 清理之前的构建产物
    console.log('Cleaning up previous build...');
    try {
      await rm('./dist', { recursive: true, force: true });
      await rm('./dist-electron', { recursive: true, force: true });
    } catch {
      console.log('No previous build to clean.');
    }

    // 创建输出目录
    await mkdir('./dist', { recursive: true });
    await mkdir('./dist-electron', { recursive: true });

    // 并行构建主进程和渲染进程
    await Promise.all([buildMain(), buildRenderer()]);

    // 复制必要资源
    await copyAssets();

    console.log('Build completed successfully!');
  } catch (error) {
    console.error('Build failed:', error);
    process.exit(1);
  }
}

main();
