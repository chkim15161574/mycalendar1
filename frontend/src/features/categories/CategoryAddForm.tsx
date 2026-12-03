import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { FieldError } from '../../components/FieldError';
import { useCreateCategory } from './hooks';

type Errors = { name?: string; form?: string };

function toErrors(e: unknown): Errors {
  if (!(e instanceof ApiError)) return { form: '서버 오류가 발생했습니다.' };
  if (e.fields?.name) return { name: e.fields.name };
  if (e.code === 'CATEGORY_NAME_TAKEN') return { name: e.message };
  return { form: e.message };
}

export function CategoryAddForm() {
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const { mutate, isPending } = useCreateCategory();

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() === '') {
      setErrors({ name: '카테고리 이름을 입력하세요.' });
      return;
    }
    setErrors({});
    mutate({ name }, { onSuccess: () => setName(''), onError: (err) => setErrors(toErrors(err)) });
  };

  return (
    <form noValidate onSubmit={onSubmit}>
      <label htmlFor="category-name">새 카테고리</label>
      <div className="inline-row">
        <input
          id="category-name"
          className="input"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? 'category-name-error' : undefined}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="btn" disabled={isPending}>
          추가
        </button>
      </div>
      <FieldError id="category-name-error" message={errors.name} />
      <FieldError message={errors.form} />
    </form>
  );
}
