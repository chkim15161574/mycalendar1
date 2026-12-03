import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { login, logout, signup } from '../../api/auth';
import { useAuthStore } from '../../stores/authStore';
import { logEvent } from '../../lib/log';

export function useLogout() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: logout,
    // 서버 실패와 무관하게 클라이언트 세션을 정리한다.
    onSettled: () => {
      useAuthStore.getState().clear();
      queryClient.clear();
      logEvent('logout');
      navigate('/login', { replace: true });
    },
  });
}

export function useLogin() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: login,
    onSuccess: ({ accessToken, user }) => {
      useAuthStore.getState().setAccessToken(accessToken);
      useAuthStore.getState().setUser(user);
      logEvent('login_succeeded', { userId: user.id });
      navigate('/', { replace: true });
    },
  });
}

// 자동 로그인 없음(SA-01): 가입 후 로그인 화면으로 이동
export function useSignup() {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: signup,
    onSuccess: (u) => {
      logEvent('signup_succeeded', { userId: u.id });
      navigate('/login');
    },
  });
}
