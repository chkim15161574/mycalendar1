import { useState, type FormEvent } from 'react';
import { FieldError } from '../../components/FieldError';
import { useSignup } from './hooks';
import { toFormErrors, validateSignup, type FormErrors } from './validate';

export function SignupForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});
  const { mutate, isPending } = useSignup();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const values = { email, password, name };
    const found = validateSignup(values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    mutate(values, { onError: (err) => setErrors(toFormErrors(err)) });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="form-field">
        <label htmlFor="signup-email">이메일</label>
        <input
          id="signup-email"
          className="input"
          type="email"
          autoComplete="email"
          aria-invalid={!!errors.email}
          aria-describedby={errors.email ? 'signup-email-error' : undefined}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <FieldError id="signup-email-error" message={errors.email} />
      </div>
      <div className="form-field">
        <label htmlFor="signup-password">비밀번호</label>
        <span className="field-hint">(8자 이상)</span>
        <input
          id="signup-password"
          className="input"
          type="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          aria-describedby={errors.password ? 'signup-password-error' : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <FieldError id="signup-password-error" message={errors.password} />
      </div>
      <div className="form-field">
        <label htmlFor="signup-name">이름</label>
        <input
          id="signup-name"
          className="input"
          type="text"
          autoComplete="name"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? 'signup-name-error' : undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <FieldError id="signup-name-error" message={errors.name} />
      </div>
      <FieldError message={errors.form} />
      <button type="submit" className="btn btn-primary" disabled={isPending}>
        가입하기
      </button>
    </form>
  );
}
