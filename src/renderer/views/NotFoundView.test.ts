/**
 * @vitest-environment jsdom
 */
import { mount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { defineComponent } from 'vue';
import { createMemoryHistory, createRouter } from 'vue-router';
import { describe, expect, it } from 'vitest';
import { getMessages } from '@shared/i18n';
import NotFoundView from './NotFoundView.vue';

const EmptyView = defineComponent({ template: '<div />' });

describe('NotFoundView', () => {
  it('渲染 404 文案与返回首页入口', async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/', component: EmptyView }],
    });
    await router.push('/');
    await router.isReady();

    const wrapper = mount(NotFoundView, {
      global: { plugins: [createPinia(), router] },
    });
    const messages = getMessages('zh-CN');

    expect(wrapper.text()).toContain('404');
    expect(wrapper.text()).toContain(messages.notFound.title);
    expect(wrapper.text()).toContain(messages.notFound.description);
    expect(wrapper.text()).toContain(messages.notFound.backHome);

    wrapper.unmount();
  });
});
