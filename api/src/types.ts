export type UserRole = 'owner' | 'kasir';

export type AuthUser = {
  id: string;
  name: string;
  username: string;
  role: UserRole;
  isActive: boolean;
};

export type AppEnv = {
  Variables: {
    auth: AuthUser;
    requestId: string;
  };
};
