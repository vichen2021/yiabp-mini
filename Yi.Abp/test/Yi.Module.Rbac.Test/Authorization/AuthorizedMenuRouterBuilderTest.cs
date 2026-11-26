using Shouldly;
using Yi.Module.Rbac.Domain.Authorization;
using Yi.Module.Rbac.Domain.Entities;
using Yi.Module.Rbac.Domain.Shared.Consts;
using Yi.Module.Rbac.Domain.Shared.Enums;
using Xunit;

namespace Yi.Module.Rbac.Test.Authorization;

/// <summary>
/// 测试页面和按钮权限互不联动，以及停用、删除和跨租户的角色是否被排除
/// </summary>
public class AuthorizedMenuRouterBuilderTest
{
    /// <summary>
    /// 只给查询操作时不返回管理页面，另给页面权限后才返回页面及其上级目录
    /// </summary>
    [Fact]
    public void QueryAction_ShouldNotGrantParentPage()
    {
        var catalogue = Menu(MenuTypeEnum.Catalogue);
        var page = Menu(MenuTypeEnum.Menu, catalogue.Id);
        var action = Menu(MenuTypeEnum.Component, page.Id);
        page.PermissionCode = action.PermissionCode = "system:post:query";
        var sibling = Menu(MenuTypeEnum.Menu, catalogue.Id);
        List<MenuAggregateRoot> all = [catalogue, page, action, sibling];

        AuthorizedMenuRouterBuilder.Build([action.Id], all).ShouldBeEmpty();
        AuthorizedMenuRouterBuilder.Build([catalogue.Id], all).ShouldBeEmpty();
        var result = AuthorizedMenuRouterBuilder.Build([page.Id, action.Id, page.Id], all);
        result.Select(menu => menu.Id).Order().ShouldBe(new[] { catalogue.Id, page.Id }.Order());
    }

    /// <summary>
    /// 有访问权限的隐藏页面仍返回路由，隐藏菜单不等于禁止访问
    /// </summary>
    [Fact]
    public void HiddenPage_ShouldKeepHiddenRoute()
    {
        var page = Menu(MenuTypeEnum.Menu);
        page.IsShow = false;
        var routes = AuthorizedMenuRouterBuilder.Build([page.Id], [page]).RouterBuild();
        routes.ShouldHaveSingleItem().Hidden.ShouldBeTrue();
    }

    /// <summary>
    /// 上级目录不存在、已停用、已删除、菜单来源不符或类型错误时，不返回该页面
    /// </summary>
    [Theory]
    [InlineData("missing")]
    [InlineData("disabled")]
    [InlineData("deleted")]
    [InlineData("page")]
    [InlineData("action")]
    [InlineData("source")]
    public void InvalidAncestor_ShouldRejectWholePath(string invalid)
    {
        var parent = Menu(MenuTypeEnum.Catalogue);
        var page = Menu(MenuTypeEnum.Menu, parent.Id);
        if (invalid == "disabled") parent.State = false;
        if (invalid == "deleted") parent.IsDeleted = true;
        if (invalid == "page") parent.MenuType = MenuTypeEnum.Menu;
        if (invalid == "action") parent.MenuType = MenuTypeEnum.Component;
        if (invalid == "source") parent.MenuSource = (MenuSourceEnum)999;
        List<MenuAggregateRoot> all = invalid == "missing" ? [page] : [parent, page];

        AuthorizedMenuRouterBuilder.Build([page.Id], all).ShouldBeEmpty();
    }

    /// <summary>
    /// 上级目录出现循环时跳过该页面，其他正常页面仍能返回
    /// </summary>
    [Fact]
    public void Cycle_ShouldRejectOnlyAffectedPage()
    {
        var parent = Menu(MenuTypeEnum.Catalogue);
        parent.ParentId = parent.Id;
        var invalid = Menu(MenuTypeEnum.Menu, parent.Id);
        var valid = Menu(MenuTypeEnum.Menu);
        var result = AuthorizedMenuRouterBuilder.Build([invalid.Id, valid.Id], [parent, invalid, valid]);
        result.ShouldHaveSingleItem().Id.ShouldBe(valid.Id);
    }

    /// <summary>
    /// 合并多个角色的权限时排除停用、删除和其他租户的角色，并保留原始数据不变
    /// </summary>
    [Fact]
    public void GrantUnion_ShouldExcludeInvalidRolesAndMenus()
    {
        var tenant = Guid.NewGuid();
        var page = Menu(MenuTypeEnum.Menu);
        var action = Menu(MenuTypeEnum.Component, page.Id);
        var disabled = Menu(MenuTypeEnum.Component);
        disabled.State = false;
        var deleted = Menu(MenuTypeEnum.Component);
        deleted.IsDeleted = true;
        var user = new UserAggregateRoot
        {
            Roles = [
                new() { TenantId = tenant, Menus = [page, disabled, deleted] },
                new() { TenantId = tenant, Menus = [action, page] },
                new() { TenantId = tenant, State = false, Menus = [Menu(MenuTypeEnum.Menu)] },
                new() { TenantId = tenant, IsDeleted = true, Menus = [Menu(MenuTypeEnum.Menu)] },
                new() { TenantId = Guid.NewGuid(), Menus = [Menu(MenuTypeEnum.Menu)] }
            ]
        };

        RoleMenuAuthorization.GetMenus(user, tenant).Select(menu => menu.Id).Order()
            .ShouldBe(new[] { page.Id, action.Id }.Order());
        user.Roles.Count.ShouldBe(5);
        user.State = false;
        RoleMenuAuthorization.GetMenus(user, tenant).ShouldBeEmpty();
        user.State = true;
        user.IsDeleted = true;
        RoleMenuAuthorization.GetMenus(user, tenant).ShouldBeEmpty();
    }

    /// <summary>
    /// 超级管理员只在宿主下直接放行，在租户内或账号已停用时不能放行
    /// </summary>
    [Fact]
    public void SuperAdmin_ShouldBeHostOnly()
    {
        var user = new UserAggregateRoot { UserName = UserConst.SuperAdminUserName };
        RoleMenuAuthorization.IsHostSuperAdmin(user, null).ShouldBeTrue();
        RoleMenuAuthorization.IsHostSuperAdmin(user, Guid.NewGuid()).ShouldBeFalse();
        user.State = false;
        RoleMenuAuthorization.IsHostSuperAdmin(user, null).ShouldBeFalse();
    }

    /// <summary>
    /// 创建测试菜单，每次生成不同的 ID，并设置页面组件路径
    /// </summary>
    private static MenuAggregateRoot Menu(MenuTypeEnum type, Guid parentId = default)
    {
        return new MenuAggregateRoot(Guid.NewGuid(), parentId)
        {
            MenuName = "测试节点", MenuType = type, Router = "test", Component = "system/post/index"
        };
    }
}
