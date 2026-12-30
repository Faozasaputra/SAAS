import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Lock, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { AuthLayout } from '@/layouts/AuthLayout';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useToastStore } from '@/stores/toastStore';
import { appEnv } from '@/utils/env';
import { safeNextPath } from '@/utils/format';
import { loginSchema, type LoginFormValues } from './authSchemas';
import { LoginVisualShowcase } from './LoginVisualShowcase';

export function LoginView() {
  const { login, isLoggingIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const pushToast = useToastStore((s) => s.pushToast);
  const motionMode = usePreferencesStore((s) => s.motion);

  const [serverMessage, setServerMessage] = useState<string | null>(null);
  const [shakeCount, setShakeCount] = useState(0);

  useEffect(() => {
    document.title = `Masuk | ${appEnv.appName}`;
  }, []);

  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerMessage(null);
    try {
      const loggedInUser = await login(values);
      if (loggedInUser.must_change_password) {
        pushToast({
          title: 'Ganti kata sandi sementara Anda',
          description: 'Demi keamanan akun, perbarui kata sandi sebelum mengakses menu akademik.',
          variant: 'warning',
        });
        navigate('/profil', { replace: true });
        return;
      }

      pushToast({
        title: `Selamat datang, ${loggedInUser.full_name}`,
        variant: 'success',
      });
      const destination = safeNextPath(searchParams.get('next'), '/');
      navigate(destination, { replace: true });
    } catch (error) {
      const mapped = applyServerErrorsToForm(error, setError, ['username', 'password']);
      if (!mapped) {
        const message =
          error instanceof ApiError
            ? error.message
            : 'Server tidak bisa dihubungi. Periksa koneksi Anda lalu coba lagi.';
        setServerMessage(message);
      }
      setShakeCount((count) => count + 1);
      setFocus('password');
    }
  };

  return (
    <AuthLayout visual={<LoginVisualShowcase />}>
      <motion.div
        key={shakeCount}
        animate={
          shakeCount > 0 && motionMode !== 'nonaktif'
            ? { x: [0, -7, 7, -4, 4, 0] }
            : { x: 0 }
        }
        transition={{ duration: 0.3 }}
        className="space-y-5 short-landscape:space-y-3"
      >
        <div className="space-y-3 short-landscape:space-y-1.5">
          <div className="flex items-center gap-3.5 short-landscape:gap-2.5">
            <BrandLogo size="lg" />
            <div>
              <strong className="block font-display text-xl font-extrabold leading-tight tracking-tight text-ink short-landscape:text-lg">
                SAAS
              </strong>
              <span className="block text-xs font-medium text-ink-muted">{appEnv.appName}</span>
            </div>
          </div>

          <div className="space-y-1 pt-1 short-landscape:pt-0">
            <h2 className="font-editorial text-[1.75rem] font-semibold leading-tight tracking-[-0.02em] text-ink short-landscape:text-xl">
              Masuk ke akun Anda
            </h2>
            <p className="text-sm text-ink-muted short-landscape:text-xs">
              Gunakan nama pengguna administrator, NIDN dosen, atau NIM mahasiswa Anda.
            </p>
          </div>
        </div>

        {serverMessage && (
          <Notice variant="danger" role="alert">
            {serverMessage}
          </Notice>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4 short-landscape:space-y-2.5">
          <Input
            label="Nama pengguna"
            placeholder="Masukkan username, NIM, atau NIDN"
            autoComplete="username"
            autoFocus
            leftIcon={<User className="h-4 w-4" />}
            error={errors.username?.message}
            {...register('username')}
          />

          <Input
            label="Kata sandi"
            type="password"
            placeholder="Masukkan kata sandi"
            autoComplete="current-password"
            enablePasswordToggle
            leftIcon={<Lock className="h-4 w-4" />}
            error={errors.password?.message}
            {...register('password')}
          />

          <div className="pt-1 short-landscape:pt-0.5">
            <Button
              type="submit"
              variant="brand"
              size="lg"
              isLoading={isLoggingIn}
              leftIcon={<KeyRound className="h-4 w-4" />}
              className="w-full"
            >
              {isLoggingIn ? 'Memeriksa akun...' : 'Masuk'}
            </Button>
          </div>
        </form>

        <p className="border-t border-line pt-3.5 text-xs leading-relaxed text-ink-muted short-landscape:pt-2">
          Lupa kata sandi? Hubungi administrator akademik untuk membuat kata sandi sementara.
        </p>
      </motion.div>
    </AuthLayout>
  );
}
