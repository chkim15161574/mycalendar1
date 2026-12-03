import { useState, type FormEvent } from 'react';
import { ApiError } from '../../api/client';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { FieldError } from '../../components/FieldError';
import { useWithdraw } from './hooks';

type Errors = { password?: string; form?: string };

function toErrors(e: unknown): Errors {
  if (!(e instanceof ApiError)) return { form: '서버 오류가 발생했습니다.' };
  if (e.fields?.password) return { password: e.fields.password };
  if (e.code === 'INVALID_PASSWORD') return { password: e.message };
  return { form: e.message };
}

export function WithdrawSection() {
  const [expanded, setExpanded] = useState(false);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [confirming, setConfirming] = useState(false);
  const { mutate, isPending } = useWithdraw();

  const collapse = () => {
    setExpanded(false);
    setPassword('');
    setErrors({});
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password === '') {
      setErrors({ password: '비밀번호를 입력하세요.' });
      return;
    }
    setErrors({});
    setConfirming(true);
  };

  const onConfirm = () =>
    mutate(
      { password },
      {
        onError: (e) => {
          setConfirming(false);
          setErrors(toErrors(e));
        },
      },
    );

  return (
    <section className="section" aria-labelledby="withdraw-title">
      <h2 id="withdraw-title">회원 탈퇴</h2>
      {!expanded ? (
        <>
          <p>탈퇴하면 계정과 모든 데이터가 영구 삭제되며 복구할 수 없습니다.</p>
          <button type="button" className="btn" onClick={() => setExpanded(true)}>
            회원 탈퇴
          </button>
        </>
      ) : (
        <form noValidate onSubmit={onSubmit}>
          <label htmlFor="withdraw-password">본인 확인을 위해 현재 비밀번호를 입력하세요.</label>
          <div className="inline-row">
            <input
              id="withdraw-password"
              className="input"
              type="password"
              autoComplete="current-password"
              aria-invalid={!!errors.password}
              aria-describedby={errors.password ? 'withdraw-password-error' : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button type="submit" className="btn">
              탈퇴 진행
            </button>
            <button type="button" className="btn" onClick={collapse}>
              취소
            </button>
          </div>
          <FieldError id="withdraw-password-error" message={errors.password} />
          <FieldError message={errors.form} />
        </form>
      )}
      {confirming && (
        <ConfirmDialog
          title="회원 탈퇴 최종 확인"
          confirmLabel="탈퇴"
          isPending={isPending}
          onConfirm={onConfirm}
          onCancel={() => setConfirming(false)}
        >
          <p>정말 탈퇴하시겠습니까?</p>
          <p>계정, 카테고리, 일정, 반복 시리즈가 즉시 영구 삭제되며 복구할 수 없습니다.</p>
        </ConfirmDialog>
      )}
    </section>
  );
}
