import { getMessages, normalizeLocale } from '@shared/i18n';

/**
 * 把配置映射到文档级元信息：
 * - `<html lang>` 跟随 language，屏幕阅读器与浏览器翻译依赖它
 * - 窗口标题取 appName，未配置时回退到当前语言的默认标题
 *
 * 只做投影，不写回配置；配置只读，标题与语言都以 .env 为准。
 */
export function applyDocumentMetadata(config: { appName: string; language: string }): void {
  if (typeof document === 'undefined') {
    return;
  }

  const locale = normalizeLocale(config.language);
  document.documentElement.lang = locale;
  document.title = config.appName.trim() || getMessages(locale).app.defaultTitle;
}
