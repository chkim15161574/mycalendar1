import { Link } from 'react-router';
import { LoginForm } from '../features/auth/LoginForm';

export function LoginPage() {
  return (
    <main className="auth-page">
      <p className="app-name">mycalendar</p>
      <h1>로그인</h1>
      <LoginForm />
      <p className="auth-switch">
        계정이 없으신가요? <Link to="/signup">회원가입</Link>
      </p>
    </main>
  );
}
