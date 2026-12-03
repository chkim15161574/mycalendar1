import { NavLink, Outlet } from 'react-router';
import { useLogout } from '../features/auth/hooks';
import { ThemeToggle } from './ThemeToggle';

export function AppLayout() {
  const { mutate, isPending } = useLogout();
  return (
    <>
      <header className="app-header">
        <span className="app-name">mycalendar</span>
        <nav className="app-nav" aria-label="주 메뉴">
          <NavLink to="/" end>
            목록
          </NavLink>
          <NavLink to="/calendar">캘린더</NavLink>
          <NavLink to="/categories">카테고리</NavLink>
          <NavLink to="/me">내 정보</NavLink>
        </nav>
        <button
          type="button"
          className="btn app-logout"
          disabled={isPending}
          onClick={() => mutate()}
        >
          로그아웃
        </button>
        <ThemeToggle />
      </header>
      <main className="app-main">
        <Outlet />
      </main>
    </>
  );
}
