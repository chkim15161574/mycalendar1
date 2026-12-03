import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { changePassword, getMe, updateMe, withdraw } from '../../api/users';
import { logEvent } from '../../lib/log';
import { useAuthStore } from '../../stores/authStore';

export function useMe() {
  const hasToken = useAuthStore((s) => s.accessToken !== null);
  return useQuery({ queryKey: ['me'], queryFn: getMe, enabled: hasToken, retry: false });
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateMe,
    onSuccess: (u) => {
      useAuthStore.getState().setUser({ id: u.id, name: u.name });
      logEvent('me_updated');
      return queryClient.invalidateQueries({ queryKey: ['me'] });
    },
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: changePassword,
    onSuccess: () => logEvent('password_changed'),
  });
}

export function useWithdraw() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: withdraw,
    onSuccess: () => {
      useAuthStore.getState().clear();
      queryClient.clear();
      logEvent('withdraw_succeeded');
      navigate('/login', { replace: true });
    },
  });
}
