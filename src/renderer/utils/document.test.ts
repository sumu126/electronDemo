/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { getMessages } from '@shared/i18n';
import { applyDocumentMetadata } from './document';

describe('applyDocumentMetadata', () => {
  beforeEach(() => {
    document.documentElement.lang = '';
    document.title = '';
  });

  it('language 驱动 <html lang>，appName 驱动窗口标题', () => {
    applyDocumentMetadata({ appName: 'Demo', language: 'en-US' });

    expect(document.documentElement.lang).toBe('en-US');
    expect(document.title).toBe('Demo');
  });

  it('appName 为空时回退到当前语言的默认标题', () => {
    applyDocumentMetadata({ appName: '', language: 'en-US' });

    expect(document.title).toBe(getMessages('en-US').app.defaultTitle);
  });

  it('未知语言回退默认语言', () => {
    applyDocumentMetadata({ appName: 'Demo', language: 'fr-FR' });

    expect(document.documentElement.lang).toBe('zh-CN');
  });
});
