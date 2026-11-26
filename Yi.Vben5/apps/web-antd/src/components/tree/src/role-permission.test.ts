import { describe, expect, it } from 'vitest';

import {
  buildRolePermissionRows,
  getRolePermissionKeys,
  setRolePermissionKeys,
} from './role-permission';

const menus = [
  {
    id: 'catalogue',
    parentId: '',
    menuName: '系统管理',
    menuType: 'Catalogue',
    orderNum: 0,
    children: [
      {
        id: 'page',
        parentId: 'catalogue',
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
          {
            id: 'edit',
            parentId: 'page',
            menuName: '修改',
            menuType: 'F',
            orderNum: 0,
          },
        ],
      },
      {
        id: 'lookup',
        parentId: 'catalogue',
        menuName: '公共选项',
        menuType: 'Component',
        orderNum: 0,
      },
    ],
  },
];

describe('角色页面与操作授权', () => {
  it('分别投影页面与操作，支持目录下直接挂载的操作且不修改输入', () => {
    const original = JSON.stringify(menus);
    const rows = buildRolePermissionRows(menus);
    expect(getRolePermissionKeys(rows, 'pages')).toEqual(['page']);
    expect(getRolePermissionKeys(rows, 'actions')).toEqual([
      'lookup',
      'query',
      'edit',
    ]);
    expect(JSON.stringify(menus)).toBe(original);
  });

  it('只有查询操作的角色回显后不自动选择页面', () => {
    const selected = setRolePermissionKeys([], ['query'], true);
    expect(selected).toEqual(['query']);
    expect(
      getRolePermissionKeys(buildRolePermissionRows(menus), 'pages').filter(
        (id) => selected.includes(id),
      ),
    ).toEqual([]);
  });

  it('页面取消及页签清空保留另一类授权和历史目录节点', () => {
    const rows = buildRolePermissionRows(menus);
    let selected = setRolePermissionKeys(
      ['catalogue', 'query'],
      ['page'],
      true,
    );
    selected = setRolePermissionKeys(
      selected,
      getRolePermissionKeys(rows, 'pages'),
      false,
    );
    expect(selected).toEqual(['catalogue', 'query']);
    selected = setRolePermissionKeys(
      selected,
      getRolePermissionKeys(rows, 'actions'),
      false,
    );
    expect(selected).toEqual(['catalogue']);
  });

  it('当前页签全选不会授予另一类节点，并能无损往返保存', () => {
    const rows = buildRolePermissionRows(menus);
    const selected = setRolePermissionKeys(
      [],
      getRolePermissionKeys(rows, 'actions'),
      true,
    );
    expect(selected).not.toContain('page');
    expect(setRolePermissionKeys(selected, selected, true)).toEqual(selected);
    expect(setRolePermissionKeys(selected, ['page'], true)).not.toContain(
      'catalogue',
    );
  });
});
