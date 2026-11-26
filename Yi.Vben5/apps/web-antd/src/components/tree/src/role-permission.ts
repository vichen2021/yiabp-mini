import type { MenuOption } from '#/api/system/menu/model';

export type PermissionKey = number | string;
export type PermissionTab = 'actions' | 'pages';

export interface RolePermissionRow {
  id: string;
  menuName: string;
  pageId?: string;
  permissions: { id: string; label: string }[];
  children?: RolePermissionRow[];
}

/** 识别页面、目录和按钮，兼容后端返回的枚举名称、数字和旧版字母编码 */
function nodeType(value: string): 'action' | 'catalogue' | 'page' | 'unknown' {
  const type = String(value).toLowerCase();
  if (['1', 'c', 'menu'].includes(type)) return 'page';
  if (['2', 'f', 'component', 'button'].includes(type)) return 'action';
  if (
    ['0', 'm', 'catalogue', 'catalog', 'directory', 'folder'].includes(type)
  ) {
    return 'catalogue';
  }
  return 'unknown';
}

/** 把菜单树整理成表格数据，按钮放在所属页面或目录的操作栏中 */
export function buildRolePermissionRows(
  menus: MenuOption[],
): RolePermissionRow[] {
  return menus.map((menu) => {
    const children = menu.children ?? [];
    const actions = children.filter(
      (child) => nodeType(child.menuType) === 'action',
    );
    const isAction = nodeType(menu.menuType) === 'action';
    return {
      id: menu.id,
      menuName: menu.menuName,
      pageId: nodeType(menu.menuType) === 'page' ? menu.id : undefined,
      permissions: (isAction ? [menu] : actions).map((action) => ({
        id: action.id,
        label: action.menuName,
      })),
      children: buildRolePermissionRows(
        children.filter((child) => nodeType(child.menuType) !== 'action'),
      ),
    };
  });
}

/** 获取当前页签可勾选的 ID，让全选和清空只影响当前页签 */
export function getRolePermissionKeys(
  rows: RolePermissionRow[],
  tab: PermissionTab,
): PermissionKey[] {
  return rows.flatMap((row) => [
    ...(tab === 'pages'
      ? row.pageId
        ? [row.pageId]
        : []
      : row.permissions.map((permission) => permission.id)),
    ...getRolePermissionKeys(row.children ?? [], tab),
  ]);
}

/** 勾选或取消指定的 ID，其他已选项保持不变 */
export function setRolePermissionKeys(
  selected: PermissionKey[],
  keys: PermissionKey[],
  checked: boolean,
): PermissionKey[] {
  const result = new Set(selected);
  keys.forEach((key) => {
    if (checked) result.add(key);
    else result.delete(key);
  });
  return [...result];
}
