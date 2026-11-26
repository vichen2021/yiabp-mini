<script setup lang="ts">
import type { MenuOption } from '#/api/system/menu/model';
import type {
  PermissionKey,
  PermissionTab,
  RolePermissionRow,
} from './role-permission';

import { computed, nextTick, ref, watch } from 'vue';

import { Button, Checkbox, Empty, Space, Tabs } from 'antdv-next';

import { useVbenVxeGrid } from '#/adapter/vxe-table';

import {
  buildRolePermissionRows,
  getRolePermissionKeys,
  setRolePermissionKeys,
} from './role-permission';

const props = defineProps<{
  checkedKeys: PermissionKey[];
  menus: MenuOption[];
}>();

const activeTab = ref<PermissionTab>('pages');
const selectedKeys = ref<PermissionKey[]>([]);
const rows = computed(() => buildRolePermissionRows(props.menus));
const currentKeys = computed(() =>
  getRolePermissionKeys(rows.value, activeTab.value),
);
const selectedCount = computed(
  () => currentKeys.value.filter(isSelected).length,
);
const tabs = [
  { key: 'pages', label: '页面访问' },
  { key: 'actions', label: '操作权限' },
];

const [PermissionTable, tableApi] = useVbenVxeGrid<RolePermissionRow>({
  gridOptions: {
    columns: [
      {
        field: 'menuName',
        title: '模块名称',
        treeNode: true,
        minWidth: 220,
        align: 'left',
      },
      {
        field: 'grants',
        title: '授权',
        minWidth: 280,
        align: 'left',
        slots: { default: 'grants' },
      },
    ],
    height: 'auto',
    pagerConfig: { enabled: false },
    proxyConfig: { enabled: false },
    rowConfig: { keyField: 'id' },
    treeConfig: { childrenField: 'children', expandAll: true },
    toolbarConfig: { enabled: false },
    showOverflow: false,
  },
});

/** 判断这个页面或操作是否已勾选 */
function isSelected(key: PermissionKey): boolean {
  return selectedKeys.value.includes(key);
}

/** 勾选或取消一项，页面和操作互不联动 */
function setSelected(key: PermissionKey, checked: boolean) {
  selectedKeys.value = setRolePermissionKeys(
    selectedKeys.value,
    [key],
    checked,
  );
}

/** 全选或清空当前页签，不改动另一个页签，也不删除旧数据中的目录授权 */
function selectCurrentTab(checked: boolean) {
  selectedKeys.value = setRolePermissionKeys(
    selectedKeys.value,
    currentKeys.value,
    checked,
  );
}

/** 展开或折叠全部行，不改变勾选结果 */
function setExpanded(expanded: boolean) {
  tableApi.grid.setAllTreeExpand(expanded);
}

/** 按固定顺序返回已选 ID，避免只因勾选顺序不同就提示有未保存的修改 */
function getCheckedKeys(): PermissionKey[] {
  return [...selectedKeys.value].sort((left, right) =>
    String(left).localeCompare(String(right)),
  );
}

watch(
  () => props.checkedKeys,
  (keys) => {
    selectedKeys.value = [...new Set(keys ?? [])];
  },
  { immediate: true },
);

watch(
  rows,
  async (value) => {
    await nextTick();
    await tableApi.grid.loadData(value);
    await tableApi.grid.setAllTreeExpand(true);
  },
  { immediate: true },
);

defineExpose({ getCheckedKeys });
</script>

<template>
  <div class="flex h-full min-h-0 w-full flex-col">
    <Tabs v-model:active-key="activeTab" :items="tabs" />
    <p class="text-muted-foreground mb-3 text-sm">
      <template v-if="activeTab === 'pages'">
        选择可进入的页面。页面自带的权限标识仍会授予对应接口权限，其他操作需单独选择。
      </template>
      <template v-else>
        操作权限用于按钮和接口调用，勾选后不会自动开放所属管理页面。
      </template>
    </p>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <span class="text-muted-foreground text-sm"
        >已选 {{ selectedCount }} 项</span
      >
      <Space wrap>
        <Button size="small" @click="selectCurrentTab(true)"
          >全选当前页签</Button
        >
        <Button size="small" @click="selectCurrentTab(false)"
          >清空当前页签</Button
        >
        <Button size="small" @click="setExpanded(true)">展开</Button>
        <Button size="small" @click="setExpanded(false)">折叠</Button>
      </Space>
    </div>
    <PermissionTable class="min-h-0 flex-1">
      <template #empty>
        <Empty description="暂无可配置的授权项" />
      </template>
      <template #grants="{ row }">
        <template v-if="activeTab === 'pages'">
          <Checkbox
            v-if="row.pageId"
            :checked="isSelected(row.pageId)"
            @update:checked="setSelected(row.pageId, $event)"
          >
            允许访问 {{ row.menuName }}
          </Checkbox>
          <span v-else class="text-muted-foreground text-xs">目录分组</span>
        </template>
        <div v-else class="flex flex-wrap gap-x-4 gap-y-2">
          <Checkbox
            v-for="permission in row.permissions"
            :key="permission.id"
            :checked="isSelected(permission.id)"
            @update:checked="setSelected(permission.id, $event)"
          >
            {{ permission.label }}
          </Checkbox>
          <span
            v-if="row.permissions.length === 0"
            class="text-muted-foreground text-xs"
          >
            无直接操作权限
          </span>
        </div>
      </template>
    </PermissionTable>
  </div>
</template>
