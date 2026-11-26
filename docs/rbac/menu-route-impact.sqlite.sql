-- 在 SQLite 数据库副本上执行，找出只分配了按钮、没有分配所属页面的角色，供升级时核对
-- 这里只查询，不修改授权；用于其他数据库前，需要调整 SQL 写法和表名
-- 用户可能通过其他角色获得页面权限；上级目录配置也会影响访问，最终以用户实际返回的路由为准
WITH RECURSIVE Ancestors(RoleId, MenuId) AS (
    SELECT rm.RoleId, m.Id
    FROM RoleMenu rm
    JOIN "Role" r ON r.Id = rm.RoleId AND r.State = 1 AND r.IsDeleted = 0
    JOIN Menu m ON m.Id = rm.MenuId AND m.State = 1 AND m.IsDeleted = 0
    WHERE m.MenuType = 2 AND m.MenuSource = 0
    UNION
    SELECT a.RoleId, parent.Id
    FROM Ancestors a
    JOIN Menu child ON child.Id = a.MenuId
    JOIN Menu parent ON parent.Id = child.ParentId
    WHERE parent.State = 1 AND parent.IsDeleted = 0 AND parent.MenuSource = 0
)
SELECT DISTINCT r.Id AS RoleId, r.TenantId, r.RoleName, r.RoleCode,
       page.Id AS PageId, page.MenuName, page.PermissionCode AS PagePermissionCode,
       '旧逻辑可能推导页面，新逻辑需要显式授权' AS Impact
FROM Ancestors a
JOIN "Role" r ON r.Id = a.RoleId
JOIN Menu page ON page.Id = a.MenuId AND page.MenuType = 1
WHERE NOT EXISTS (
    SELECT 1 FROM RoleMenu explicitGrant
    WHERE explicitGrant.RoleId = a.RoleId AND explicitGrant.MenuId = page.Id
)
ORDER BY r.TenantId, r.RoleName, page.MenuName;
