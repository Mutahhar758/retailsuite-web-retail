import { useCallback, useMemo } from 'react';
import { useAuthStore } from '../stores/useAuthStore';

export const AppAction = {
  View: 'View',
  Search: 'Search',
  Create: 'Create',
  Update: 'Update',
  Delete: 'Delete',
  Export: 'Export',
  Print: 'Print',
} as const;

export const AppResource = {
  InventoryItems: 'InventoryItems',
  ItemCategories: 'ItemCategories',
  Brands: 'Brands',
  Units: 'Units',
  Customers: 'Customers',
  CustomerCategories: 'CustomerCategories',
} as const;

export function usePermissions() {
  const isOwner = useAuthStore(
    (s) => Boolean(s.user?.isOwner || (s.user as any)?.IsOwner)
  );
  const permissions = useAuthStore((s) => s.permissions);

  const permissionSet = useMemo(() => new Set(permissions), [permissions]);

  const hasPermission = useCallback(
    (action: string, resource: string) => {
      if (isOwner) return true;
      return permissionSet.has(`Permissions.${resource}.${action}`);
    },
    [isOwner, permissionSet]
  );

  const hasAnyPermission = useCallback(
    (checks: Array<{ action: string; resource: string }>) => {
      if (isOwner) return true;
      return checks.some(({ action, resource }) =>
        permissionSet.has(`Permissions.${resource}.${action}`)
      );
    },
    [isOwner, permissionSet]
  );

  return {
    isOwner,
    permissions,
    hasPermission,
    hasAnyPermission,
  };
}
