import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp, defineComponent, h, nextTick, ref } from 'vue';

import RolePermissionSelect from './role-permission-select.vue';

// 按需导入真实控件，避免日期选择器的导入问题导致本测试无法运行
vi.mock('antdv-next', async () => {
  const [button, checkbox, empty, space, tabs] = await Promise.all([
    import('antdv-next/dist/button/index'),
    import('antdv-next/dist/checkbox/index'),
    import('antdv-next/dist/empty/index'),
    import('antdv-next/dist/space/index'),
    import('antdv-next/dist/tabs/index'),
  ]);
  return {
    Button: button.default,
    Checkbox: checkbox.default,
    Empty: empty.default,
    Space: space.default,
    Tabs: tabs.default,
  };
});

// 用简单容器代替 VXE 表格，保留真实页签和复选框，测试用户点击后勾选结果是否正确
vi.mock('#/adapter/vxe-table', () => ({
  useVbenVxeGrid: () => {
    const rows = ref<any[]>([]);
    const table = defineComponent({
      setup(_, { slots }) {
        /** 显示每行及其子行的复选框，供测试点击 */
        function renderRows(items: any[]): any[] {
          return items.flatMap((row) => [
            h('div', { 'data-row': row.id }, slots.grants?.({ row })),
            ...renderRows(row.children ?? []),
          ]);
        }
        return () => h('div', renderRows(rows.value));
      },
    });
    return [
      table,
      {
        grid: {
          loadData: async (value: any[]) => {
            rows.value = value;
          },
          setAllTreeExpand: vi.fn(),
        },
      },
    ];
  },
}));

const menus = [
  {
    id: 'page',
    parentId: '',
    menuName: '部门管理',
    menuType: 'Menu',
    orderNum: 0,
    children: [
      {
        id: 'query',
        parentId: 'page',
        menuName: '查询',
        menuType: 'Component',
        orderNum: 0,
      },
    ],
  },
];
let teardown: (() => void) | undefined;

afterEach(() => teardown?.());

/** 等待表格数据加载和界面更新完成 */
async function flushView() {
  for (let i = 0; i < 5; i++) await nextTick();
}

/** 根据显示文字找到控件，点击后等待界面更新 */
async function clickText(root: HTMLElement, selector: string, text: string) {
  const control = [...root.querySelectorAll<HTMLElement>(selector)].find(
    (element) => element.textContent?.includes(text),
  );
  expect(control).toBeDefined();
  control!.click();
  await flushView();
}

describe('角色授权选择器交互', () => {
  it('操作单独回显，页面勾选、取消和页签全选清空互不影响', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const app = createApp(RolePermissionSelect, {
      menus,
      checkedKeys: ['query'],
    });
    const component = app.mount(root) as unknown as {
      getCheckedKeys: () => string[];
    };
    teardown = () => {
      app.unmount();
      root.remove();
    };
    await flushView();

    expect(
      root.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    ).toBe(false);
    expect(component.getCheckedKeys()).toEqual(['query']);
    await clickText(root, 'label', '允许访问');
    expect(component.getCheckedKeys()).toEqual(['page', 'query']);
    await clickText(root, 'label', '允许访问');
    expect(component.getCheckedKeys()).toEqual(['query']);

    await clickText(root, '[role="tab"]', '操作权限');
    expect(
      root.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    ).toBe(true);
    await clickText(root, 'button', '清空当前页签');
    expect(component.getCheckedKeys()).toEqual([]);
    await clickText(root, 'button', '全选当前页签');
    expect(component.getCheckedKeys()).toEqual(['query']);
    await clickText(root, '[role="tab"]', '页面访问');
    expect(
      root.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    ).toBe(false);

    app.unmount();
    const reloaded = createApp(RolePermissionSelect, {
      menus,
      checkedKeys: component.getCheckedKeys(),
    });
    const restored = reloaded.mount(root) as unknown as {
      getCheckedKeys: () => string[];
    };
    teardown = () => {
      reloaded.unmount();
      root.remove();
    };
    await flushView();
    expect(restored.getCheckedKeys()).toEqual(['query']);
    expect(
      root.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked,
    ).toBe(false);
  });
});
