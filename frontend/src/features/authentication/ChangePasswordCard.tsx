import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader, Notice } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { useAuth } from '@/hooks/useAuth';
import { ApiError, applyServerErrorsToForm } from '@/services/errorHandler';
import { useToastStore } from '@/stores/toastStore';
import { changePasswordSchema, type ChangePasswordFormValues } from './authSchemas';

export function ChangePasswordCard({ onTemporaryUnlocked }: { onTemporaryUnlocked?: () => void }) {
  const { user, changePassword, isChangingPassword } = useAuth();
  const pushToast = useToastStore((s) => s.pushToast);
  const [generalError, setGeneralError] = useState<string | null>(null);

  const wasTemporary = Boolean(user?.must_change_password);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      current_password: '',
      new_password: '',
      confirm_password: '',
    },
  });

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setGeneralError(null);
    try {
      await changePassword({
        current_password: values.current_password,
        new_password: values.new_password,
      });
      reset();
      pushToast({
        title: 'Kata sandi diperbarui.',
        description: 'Sesi Anda telah diperbarui dengan aman.',
        variant: 'success',
      });
      if (wasTemporary) {
        onTemporaryUnlocked?.();
      }
    } catch (error) {
      const mapped = applyServerErrorsToForm(error, setError, [
        'current_password',
        'new_password',
      ]);
      if (!mapped) {
        setGeneralError(
          error instanceof ApiError ? error.message : 'Gagal memperbarui kata sandi.',
        );
      }
    }
  };

  return (
    <Card padded className="space-y-4">
      {wasTemporary && (
        <Notice variant="warning" role="status">
          Ganti kata sandi sementara Anda terlebih dahulu untuk mulai mengakses fitur aplikasi.
        </Notice>
      )}

      <CardHeader
        title="Ganti kata sandi"
        description="Mengganti kata sandi akan mengakhiri sesi aktif di perangkat lain secara otomatis."
      />

      {generalError && (
        <Notice variant="danger" role="alert">
          {generalError}
        </Notice>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Input
          label="Kata sandi saat ini"
          type="password"
          autoComplete="current-password"
          enablePasswordToggle
          required
          error={errors.current_password?.message}
          {...register('current_password')}
        />

        <Input
          label="Kata sandi baru"
          type="password"
          autoComplete="new-password"
          enablePasswordToggle
          required
          hint="Minimal 10 karakter serta memuat kombinasi huruf dan angka."
          error={errors.new_password?.message}
          {...register('new_password')}
        />

        <Input
          label="Konfirmasi kata sandi baru"
          type="password"
          autoComplete="new-password"
          enablePasswordToggle
          required
          error={errors.confirm_password?.message}
          {...register('confirm_password')}
        />

        <div className="flex justify-end pt-1">
          <Button
            type="submit"
            variant="brand"
            isLoading={isChangingPassword}
            leftIcon={<KeyRound className="h-4 w-4" />}
          >
            Simpan kata sandi baru
          </Button>
        </div>
      </form>
    </Card>
  );
}
