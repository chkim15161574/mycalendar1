import { Link } from 'react-router';
import { SignupForm } from '../features/auth/SignupForm';

export function SignupPage() {
  return (
    <main className="auth-page">
      <p className="app-name">mycalendar</p>
      <h1>회원가입</h1>
      <SignupForm />
      <p className="auth-switch">
        이미 계정이 있으신가요? <Link to="/login">로그인</Link>
      </p>
    </main>
  );
}
