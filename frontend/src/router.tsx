import { useEffect } from 'react';
import { createBrowserRouter, Navigate, Outlet, type RouteObject } from 'react-router';
import { refreshAccessToken } from './api/client';
import { useAuthStore } from './stores/authStore';
import { useMe } from './features/users/hooks';
import { logEvent } from './lib/log';
import { AppLayout } from './components/AppLayout';
import { ScheduleListPage } from './pages/ScheduleListPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { ScheduleFormPage } from './pages/ScheduleFormPage';
import { CalendarPage } from './pages/CalendarPage';
import { MyInfoPage } from './pages/MyInfoPage';
import { CategoryPage } from './pages/CategoryPage';

type SessionStatus = 'pending' | 'authed' | 'guest';

// 새로고침 후 AT가 없으면 RT 쿠키로 1회 복원을 시도한다.
function useSessionStatus(): SessionStatus {
  const hasToken = useAuthStore((s) => s.accessToken !== null);
  const isChecked = useAuthStore((s) => s.isSessionChecked);

  useEffect(() => {
    const { isSessionChecked, accessToken, setSessionChecked } = useAuthStore.getState();
    if (isSessionChecked) return;
    // 이미 AT가 있으면(로그인 직후 등) 복원할 필요가 없다
    if (accessToken !== null) return setSessionChecked();
    refreshAccessToken()
      .then(
        () => logEvent('auth_restored'),
        () => logEvent('auth_restore_failed'),
      )
      .finally(() => useAuthStore.getState().setSessionChecked());
  }, []);

  if (hasToken) return 'authed';
  return isChecked ? 'guest' : 'pending';
}

const Loading = () => <p>불러오는 중...</p>;

function RequireAuth() {
  const status = useSessionStatus();
  const me = useMe();
  if (status === 'pending') return <Loading />;
  if (status === 'guest') return <Navigate to="/login" replace />;
  if (me.isError) return <p role="alert">내 정보를 불러오지 못했습니다.</p>;
  if (!me.isSuccess) return <Loading />;
  return <Outlet />;
}

function GuestOnly() {
  const status = useSessionStatus();
  if (status === 'pending') return <Loading />;
  if (status === 'authed') return <Navigate to="/" replace />;
  return <Outlet />;
}

export const routes: RouteObject[] = [
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <ScheduleListPage /> },
          { path: 'schedules/new', element: <ScheduleFormPage /> },
          { path: 'schedules/:id/edit', element: <ScheduleFormPage /> },
          { path: 'calendar', element: <CalendarPage /> },
          { path: 'me', element: <MyInfoPage /> },
          { path: 'categories', element: <CategoryPage /> },
        ],
      },
    ],
  },
  {
    element: <GuestOnly />,
    children: [
      { path: 'login', element: <LoginPage /> },
      { path: 'signup', element: <SignupPage /> },
    ],
  },
  // 없는 경로는 첫 화면으로(미로그인이면 RequireAuth가 다시 /login으로 보낸다)
  { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
