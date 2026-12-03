import { MyInfoForm } from '../features/users/MyInfoForm';
import { PasswordForm } from '../features/users/PasswordForm';
import { WithdrawSection } from '../features/users/WithdrawSection';

export function MyInfoPage() {
  return (
    <>
      <h1>내 정보</h1>
      <MyInfoForm />
      <PasswordForm />
      <WithdrawSection />
    </>
  );
}
