import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { FieldError } from '../../components/FieldError';
import { useChangePassword } from './hooks';

type Errors = { currentPassword?: string; newPassword?: string; form?: string };

function toErrors(e: unknown): Errors {
  if (!(e instanceof ApiError)) return { form: '서버 오류가 발생했습니다.' };
  if (e.fields)
    return { currentPassword: e.fields.currentPassword, newPassword: e.fields.newPassword };
  if (e.code === 'INVALID_PASSWORD') return { currentPassword: e.message };
  return { form: e.message };
}

export function PasswordForm() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [done, setDone] = useState(false);
  const { mutate, isPending } = useChangePassword();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setDone(false);
    const found: Errors = {};
    if (currentPassword === '') found.currentPassword = '현재 비밀번호를 입력하세요.';
    if (newPassword === '') found.newPassword = '새 비밀번호를 입력하세요.';
    else if (newPassword.length < 8) found.newPassword = '비밀번호는 8자 이상이어야 합니다.';
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    mutate(
      { currentPassword, newPassword },
      {
        onSuccess: () => {
          setCurrentPassword('');
          setNewPassword('');
          setDone(true);
        },
        onError: (err) => setErrors(toErrors(err)),
      },
    );
  };

  return (
    <section className="section" aria-labelledby="password-title">
      <h2 id="password-title">비밀번호 변경</h2>
      <form noValidate onSubmit={onSubmit}>
        <div className="form-field">
          <label htmlFor="current-password">현재 비밀번호</label>
          <input
            id="current-password"
            className="input"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            aria-describedby={errors.currentPassword ? 'current-password-error' : undefined}
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <FieldError id="current-password-error" message={errors.currentPassword} />
        </div>
        <div className="form-field">
          <label htmlFor="new-password">새 비밀번호</label>
          <span className="field-hint">(8자 이상)</span>
          <input
            id="new-password"
            className="input"
            type="password"
            autoComplete="new-password"
            aria-invalid={!!errors.newPassword}
            aria-describedby={errors.newPassword ? 'new-password-error' : undefined}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <FieldError id="new-password-error" message={errors.newPassword} />
        </div>
        <FieldError message={errors.form} />
        {done && (
          <p role="status" className="form-success">
            비밀번호가 변경되었습니다.
          </p>
        )}
        <button type="submit" className="btn" disabled={isPending}>
          비밀번호 변경
        </button>
      </form>
    </section>
  );
}
