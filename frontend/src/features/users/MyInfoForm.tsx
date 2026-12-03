import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import type { User } from '../../api/types';
import { FieldError } from '../../components/FieldError';
import { formatLocalDate } from '../../lib/dates';
import { useMe, useUpdateMe } from './hooks';

type Errors = { name?: string; form?: string };

function toErrors(e: unknown): Errors {
  if (!(e instanceof ApiError)) return { form: '서버 오류가 발생했습니다.' };
  if (e.fields?.name) return { name: e.fields.name };
  return { form: e.message };
}

function Form({ me }: { me: User }) {
  const [name, setName] = useState(me.name);
  const [errors, setErrors] = useState<Errors>({});
  const [saved, setSaved] = useState(false);
  const { mutate, isPending } = useUpdateMe();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    if (name.trim() === '') {
      setErrors({ name: '이름을 입력하세요.' });
      return;
    }
    setErrors({});
    mutate(
      { name },
      { onSuccess: () => setSaved(true), onError: (err) => setErrors(toErrors(err)) },
    );
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <div className="form-field">
        <span className="label-text">이메일</span> {me.email}
        <span className="field-hint">(읽기 전용)</span>
      </div>
      <div className="form-field">
        <span className="label-text">가입일</span> {formatLocalDate(me.createdAt)}
      </div>
      <div className="form-field">
        <label htmlFor="me-name">이름</label>
        <div className="inline-row">
          <input
            id="me-name"
            className="input"
            type="text"
            autoComplete="name"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'me-name-error' : undefined}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
          <button type="submit" className="btn" disabled={isPending}>
            이름 저장
          </button>
        </div>
        <FieldError id="me-name-error" message={errors.name} />
      </div>
      <FieldError message={errors.form} />
      {saved && (
        <p role="status" className="form-success">
          저장되었습니다.
        </p>
      )}
    </form>
  );
}

export function MyInfoForm() {
  const { data: me } = useMe();
  if (!me) return <p>불러오는 중...</p>;
  return <Form me={me} />;
}
