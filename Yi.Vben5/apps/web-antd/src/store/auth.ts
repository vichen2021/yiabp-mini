import type { LoginAndRegisterParams } from '@vben/common-ui';
import type { UserInfo } from '@vben/types';

import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';
import { DEFAULT_TENANT_ID } from '#/constants';
import { preferences } from '@vben/preferences';
import { resetAllStores, useAccessStore, useUserStore } from '@vben/stores';

import { notification } from 'antdv-next';
import { defineStore } from 'pinia';

import { doLogout, getUserInfoApi, loginApi } from '#/api';
import { $t } from '#/locales';
import { useLoginTenantId } from '#/utils/tenant';
import { startSignalRConnection, stopSignalRConnection } from '#/utils/signalr';

import { useDictStore } from './dict';

const SUPERADMIN_ROLE_KEY = 'superadmin';

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const router = useRouter();

  const loginLoading = ref(false);

  /**
   * 异步处理登录操作
   * Asynchronously handle the login process
   * @param params 登录表单数据
   */
  async function authLogin(
    params: LoginAndRegisterParams,
    onSuccess?: () => Promise<void> | void,
  ) {
    // 异步处理用户登录操作并获取 accessToken
    let userInfo: null | UserInfo = null;
    try {
      loginLoading.value = true;
      const { loginTenantId } = useLoginTenantId();
      loginTenantId.value =
        (params as { tenantId?: string }).tenantId ?? DEFAULT_TENANT_ID;
      const { token, refreshToken } = await loginApi(params);

      // 将 accessToken 存储到 accessStore 中
      accessStore.setAccessToken(token);
      accessStore.setRefreshToken(refreshToken);

      // 获取用户信息并存储到 accessStore 中
      userInfo = await fetchUserInfo();
      /**
       * 设置用户信息
       */
      userStore.setUserInfo(userInfo);
      /**
       * 在这里设置权限
       */
      accessStore.setAccessCodes(userInfo.permissions ?? []);

      if (accessStore.loginExpired) {
        accessStore.setLoginExpired(false);
      } else {
        onSuccess
          ? await onSuccess?.()
          : await router.push(preferences.app.defaultHomePath);
      }

      if (userInfo?.realName) {
        notification.success({
          description: `${$t('authentication.loginSuccessDesc')}:${userInfo?.realName}`,
          duration: 3,
          title: $t('authentication.loginSuccess'),
        });
      }

      startSignalRConnection();
    } finally {
      loginLoading.value = false;
    }

    return {
      userInfo,
    };
  }

  /** 清理本地会话，仅在主动退出且令牌有效时通知后端 */
  async function logout(redirect: boolean = true) {
    const token = accessStore.accessToken;
    const { loginTenantId } = useLoginTenantId();
    const tenantId = loginTenantId.value;
    accessStore.setAccessToken(null);
    try {
      await stopSignalRConnection();
      if (token) {
        await doLogout(token, tenantId);
      }
    } catch (error) {
      console.error(error);
    } finally {
      resetAllStores();
      accessStore.setLoginExpired(false);
      loginTenantId.value = DEFAULT_TENANT_ID;

      // 回登陆页带上当前路由地址
      await router.replace({
        path: LOGIN_PATH,
        query: redirect
          ? {
              redirect: encodeURIComponent(router.currentRoute.value.fullPath),
            }
          : {},
      });
    }
  }

  async function fetchUserInfo() {
    const backUserInfo = await getUserInfoApi();
    /**
     * 登录超时的情况
     */
    if (!backUserInfo) {
      throw new Error('获取用户信息失败.');
    }
    const {
      codes = [],
      permissionCodes = [],
      permissions = [],
      roleCodes = [],
      roles = [],
      user,
    } = backUserInfo;
    const accessCodes = permissions.length > 0
      ? permissions
      : permissionCodes.length > 0
        ? permissionCodes
        : codes;
    const normalizedRoles = [
      ...(roleCodes.length > 0 ? roleCodes : roles),
      ...(user.roles?.map((role) => role.roleKey).filter(Boolean) ?? []),
    ];
    const isSuperAdmin =
      user.roles?.some((role) => role.superAdmin === true) === true ||
      normalizedRoles.some(
        (role) => role.toLowerCase() === SUPERADMIN_ROLE_KEY,
      );
    if (
      isSuperAdmin &&
      !normalizedRoles.some(
        (role) => role.toLowerCase() === SUPERADMIN_ROLE_KEY,
      )
    ) {
      normalizedRoles.push(SUPERADMIN_ROLE_KEY);
    }
    /**
     * 从后台user -> vben user转换
     */
    const userInfo: UserInfo = {
      avatar: user.icon,
      permissions: accessCodes,
      realName: user.nick,
      roles: normalizedRoles,
      superAdmin: isSuperAdmin,
      userId: String(user.userId),
      username: user.userName,
      email: user.email ?? '',
    };
    console.log('userInfo', userInfo);
    userStore.setUserInfo(userInfo);
    accessStore.setAccessCodes(accessCodes);
    /**
     * 需要重新加载字典
     * 比如退出登录切换到其他租户
     */
    const dictStore = useDictStore();
    dictStore.resetCache();
    return userInfo;
  }

  function $reset() {
    loginLoading.value = false;
  }

  return {
    $reset,
    authLogin,
    fetchUserInfo,
    loginLoading,
    logout,
  };
});
