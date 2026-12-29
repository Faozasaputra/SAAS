import { z } from 'zod';

/**
 * Skema validasi Login, diselaraskan dengan LOGIN di application/routes/identity.py.
 */
export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Isi nama pengguna.')
    .max(50, 'Maksimal 50 karakter.'),
  password: z
    .string()
    .min(1, 'Isi kata sandi.')
    .max(200, 'Maksimal 200 karakter.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

/**
 * Skema validasi Ganti Kata Sandi, diselaraskan dengan accounts.check_strength()
 * dan accounts.change_password() di application/services/accounts.py:
 * - Minimal 10 karakter
 * - Wajib memuat huruf dan angka
 * - Harus berbeda dari kata sandi saat ini
 */
export const changePasswordSchema = z
  .object({
    current_password: z
      .string()
      .min(1, 'Isi kata sandi saat ini.')
      .max(200, 'Maksimal 200 karakter.'),
    new_password: z
      .string()
      .min(10, 'Minimal 10 karakter dan berisi huruf serta angka.')
      .max(200, 'Maksimal 200 karakter.')
      .refine((val) => /[A-Za-z]/.test(val) && /\d/.test(val), {
        message: 'Minimal 10 karakter dan berisi huruf serta angka.',
      }),
    confirm_password: z.string().min(1, 'Ulangi kata sandi baru.'),
  })
  .refine((data) => data.new_password !== data.current_password, {
    path: ['new_password'],
    message: 'Gunakan kata sandi yang berbeda dari kata sandi saat ini.',
  })
  .refine((data) => data.confirm_password === data.new_password, {
    path: ['confirm_password'],
    message: 'Konfirmasi kata sandi tidak cocok.',
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
