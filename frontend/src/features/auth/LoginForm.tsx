import { useState, type FormEvent } from 'react';
import { FieldError } from '../../components/FieldError';
import { useLogin } from './hooks';
import { toFormErrors, validateLogin, type FormErrors } from './validate';

export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const { mutate, isPending } = useLogin();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const values = { email, password };
    const found = validateLogin(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    mutate(values, { onError: (err) => setErrors(toFormErrors(err)) });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="form-field">
        <label htmlFor="login-email">이메일</label>
        <input
          id="login-email"
          className="input"
          type="email"
          autoComplete="email"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'login-email-error' : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <FieldError id="login-email-error" message={errors.email} />
      </div>
      <div className="form-field">
        <label htmlFor="login-password">비밀번호</label>
        <input
          id="login-password"
          className="input"
          type="password"
          autoComplete="current-password"
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? 'login-password-error' : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FieldError id="login-password-error" message={errors.password} />
      </div>
      <FieldError message={errors.form} />
      <button type="submit" className="btn btn-primary" disabled={isPending}>
        {isPending ? '로그인 중' : '로그인'}
      </button>
    </form>
  );
}
