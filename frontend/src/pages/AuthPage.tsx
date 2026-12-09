import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import {
  useAuth,
  SignupForm,
  LoginForm,
} from '../features/auth';

export default function AuthPage() {
  const { status } = useAuth();
  const [mode, setMode] = useState('login');
  const [signupMessage, setSignupMessage] = useState('');

  if (status === 'authenticated') {
    return <Navigate to="/novels" replace />;
  }
  // 탭 전환 시 이전 성공 메시지 초기화
  const switchTab = (next: 'signup' | 'login') => {
    setMode(next);
    setSignupMessage('');
  };

  // 회원가입 성공 → 성공 메시지 표시 + 로그인 화면으로 전환
  const handleSignupSuccess = (signedUpUsername: string) => {
    setSignupMessage(`${signedUpUsername}님, 회원가입 요청이 완료되었습니다. 가입 승인 이후 로그인 가능합니다.`);
    setMode('login');
  };

  return (
    <main className="auth-panel">
      <nav className="auth-tabs">
        <button
          type="button"
          className={mode === 'signup' ? 'active' : ''}
          onClick={() => switchTab('signup')}
        >
          회원가입
        </button>

        <button
          type="button"
          className={mode === 'login' ? 'active' : ''}
          onClick={() => switchTab('login')}
        >
          로그인
        </button>
      </nav>

      {signupMessage && <div className="success-banner">{signupMessage}</div>}

      {mode === 'signup' ? <SignupForm onSignupSuccess={handleSignupSuccess} /> : <LoginForm />}
    </main>
  );
}
