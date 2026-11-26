using Yi.Module.Rbac.Domain.Entities;
using Yi.Module.Rbac.Domain.Shared.Enums;

namespace Yi.Module.Rbac.Domain.Authorization;

/// <summary>
/// 根据用户已有的页面权限生成菜单路由，只有按钮权限不能打开所属页面
/// </summary>
public static class AuthorizedMenuRouterBuilder
{
    /// <summary>
    /// 补齐页面所属的上级目录；上级目录不存在、已停用或层级错误时跳过该页面
    /// </summary>
    /// <param name="grantedMenuIds">用户角色已分配的菜单 ID，宿主超级管理员传入全部菜单 ID</param>
    /// <param name="allMenus">数据库中的全部菜单，用于查找页面及其上级目录</param>
    /// <returns>用户可访问的页面及其上级目录，不包含按钮</returns>
    public static List<MenuAggregateRoot> Build(IEnumerable<Guid> grantedMenuIds, IEnumerable<MenuAggregateRoot> allMenus)
    {
        var menuMap = allMenus
            .Where(menu => !menu.IsDeleted && menu.State && menu.MenuSource == MenuSourceEnum.Ruoyi)
            .ToDictionary(menu => menu.Id);
        var result = new Dictionary<Guid, MenuAggregateRoot>();

        foreach (var id in grantedMenuIds.Distinct())
        {
            if (!menuMap.TryGetValue(id, out var page) || page.MenuType != MenuTypeEnum.Menu)
            {
                continue;
            }

            var path = new List<MenuAggregateRoot> { page };
            var visited = new HashSet<Guid> { page.Id };
            var parentId = page.ParentId;
            var valid = true;
            while (parentId != Guid.Empty)
            {
                if (!visited.Add(parentId) || !menuMap.TryGetValue(parentId, out var parent) ||
                    parent.MenuType != MenuTypeEnum.Catalogue)
                {
                    valid = false;
                    break;
                }

                path.Add(parent);
                parentId = parent.ParentId;
            }

            // 前端需要上级目录才能组织页面路由，这里补目录不会修改角色授权，也不会增加接口权限
            if (valid)
            {
                foreach (var menu in path)
                {
                    result.TryAdd(menu.Id, menu);
                }
            }
        }

        return result.Values.OrderByDescending(menu => menu.OrderNum).ToList();
    }
}
