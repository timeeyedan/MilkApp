import { useAuthStore } from '../stores/authStore';

export function useAuth() {
  const user = useAuthStore((state) => state.user);
  const session = useAuthStore((state) => state.session);
  const role = useAuthStore((state) => state.role);
  const name = useAuthStore((state) => state.name);
  const isLoading = useAuthStore((state) => state.isLoading);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const login = useAuthStore((state) => state.login);
  const logout = useAuthStore((state) => state.logout);
  const checkSession = useAuthStore((state) => state.checkSession);
  const changePassword = useAuthStore((state) => state.changePassword);

  return {
    user,
    session,
    role,
    name,
    isLoading,
    isAuthenticated,
    isOwner: role === 'owner',
    isDeliveryStaff: role === 'delivery_staff',
    login,
    logout,
    checkSession,
    changePassword,
  };
}
