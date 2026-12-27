import type { PermissionMatrix } from './modules/auth/permissions';

export type UserRole = 'owner' | 'kasir';

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  roleId: string;
  roleCode: string;
  roleName: string;
  permissions: PermissionMatrix;
  isActive: boolean;
};

export type AppEnv = {
  Variables: {
    auth: AuthUser;
    requestId: string;
  };
};
