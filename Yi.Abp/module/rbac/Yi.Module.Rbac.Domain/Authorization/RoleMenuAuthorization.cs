using Yi.Module.Rbac.Domain.Entities;
using Yi.Module.Rbac.Domain.Shared.Consts;

namespace Yi.Module.Rbac.Domain.Authorization;

/// <summary>
/// 筛选用户在当前租户下可用的角色和菜单，供页面路由和接口权限检查使用
/// </summary>
public static class RoleMenuAuthorization
{
    /// <summary>
    /// 判断用户是否为宿主超级管理员；在租户内仍需检查角色权限，不能直接放行
    /// </summary>
    public static bool IsHostSuperAdmin(UserAggregateRoot user, Guid? tenantId)
    {
        return !user.IsDeleted && user.State && tenantId == null &&
               string.Equals(user.UserName, UserConst.SuperAdminUserName, StringComparison.Ordinal);
    }

    /// <summary>
    /// 获取用户在当前租户下未停用、未删除的角色；用户已停用或删除时返回空列表
    /// </summary>
    public static List<RoleAggregateRoot> GetRoles(UserAggregateRoot user, Guid? tenantId)
    {
        return user.IsDeleted || !user.State
            ? []
            : user.Roles.Where(role => !role.IsDeleted && role.State && role.TenantId == tenantId).ToList();
    }

    /// <summary>
    /// 汇总用户各角色已分配的菜单，去掉重复、停用和已删除的菜单，不额外添加上级页面
    /// </summary>
    public static List<MenuAggregateRoot> GetMenus(UserAggregateRoot user, Guid? tenantId)
    {
        return GetRoles(user, tenantId)
            .SelectMany(role => role.Menus ?? [])
            .Where(menu => !menu.IsDeleted && menu.State)
            .DistinctBy(menu => menu.Id)
            .ToList();
    }
}
