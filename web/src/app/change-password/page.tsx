"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api/client";
import { useAuth } from "@/lib/auth/auth-context";
import { canChangeOwnPassword } from "@/lib/auth/permissions";

interface PasswordForm {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

const EMPTY_FORM: PasswordForm = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

type PasswordField = keyof PasswordForm;

export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const allowed = canChangeOwnPassword(user);
  const [form, setForm] = useState<PasswordForm>(EMPTY_FORM);
  const [visible, setVisible] = useState<Record<PasswordField, boolean>>({
    currentPassword: false,
    newPassword: false,
    confirmPassword: false,
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<PasswordField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (user && !allowed) {
      toast.info("Kata sandi akun Owner/Admin dengan akses Akun Pengguna diubah lewat halaman Akun Pengguna.");
      router.replace("/users");
    }
  }, [allowed, router, user]);

  function updateField(field: PasswordField, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    setFormError(null);
  }

  function toggleVisible(field: PasswordField) {
    setVisible((prev) => ({ ...prev, [field]: !prev[field] }));
  }

  const mutation = useMutation({
    mutationFn: async () => {
      const errors: Partial<Record<PasswordField, string>> = {};
      if (!form.currentPassword) errors.currentPassword = "Kata sandi saat ini wajib diisi.";
      if (!form.newPassword) errors.newPassword = "Kata sandi baru wajib diisi.";
      else if (form.newPassword.length < 8) errors.newPassword = "Kata sandi baru minimal 8 karakter.";
      if (!form.confirmPassword) errors.confirmPassword = "Konfirmasi kata sandi baru wajib diisi.";
      else if (form.confirmPassword !== form.newPassword) {
        errors.confirmPassword = "Konfirmasi kata sandi baru tidak sesuai.";
      }
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
        throw new Error(Object.values(errors)[0] ?? "Periksa kembali isian formulir.");
      }
      if (form.newPassword === form.currentPassword) {
        const message = "Kata sandi baru harus berbeda dari kata sandi saat ini.";
        setFieldErrors({ newPassword: message });
        throw new Error(message);
      }
      return api.changePassword({
        current_password: form.currentPassword,
        new_password: form.newPassword,
        confirm_password: form.confirmPassword,
      });
    },
    onSuccess: async () => {
      setForm(EMPTY_FORM);
      setFieldErrors({});
      setFormError(null);
      toast.success("Kata sandi berhasil diubah. Anda telah keluar dari semua perangkat, silakan masuk kembali dengan kata sandi baru.");
      await logout();
      router.replace("/login");
    },
    onError: (err) => {
      const message = err instanceof Error ? err.message : "Gagal mengubah kata sandi.";
      setFormError(message);
      toast.error(message);
    },
  });

  if (!user || !allowed) return null;

  return (
    <div>
      <PageHeader
        title="Ubah Kata Sandi"
        description="Perbarui kata sandi akun Anda untuk menjaga keamanan akses ke AutoPOS."
      />

      <div className="w-full">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)]">
                <KeyRound className="h-4.5 w-4.5" aria-hidden="true" />
              </span>
              <div>
                <CardTitle>Kata Sandi Akun</CardTitle>
                <CardDescription>
                  Gunakan minimal 8 karakter dan hindari memakai kata sandi yang sama dengan sebelumnya.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                mutation.mutate();
              }}
              noValidate
            >
              <PasswordFieldInput
                id="current-password"
                label="Kata Sandi Saat Ini"
                value={form.currentPassword}
                onChange={(value) => updateField("currentPassword", value)}
                visible={visible.currentPassword}
                onToggleVisible={() => toggleVisible("currentPassword")}
                error={fieldErrors.currentPassword ?? null}
                autoComplete="current-password"
                placeholder="Masukkan kata sandi saat ini"
              />
              <div data-testid="new-password-grid" className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <PasswordFieldInput
                  id="new-password"
                  label="Kata Sandi Baru"
                  value={form.newPassword}
                  onChange={(value) => updateField("newPassword", value)}
                  visible={visible.newPassword}
                  onToggleVisible={() => toggleVisible("newPassword")}
                  error={fieldErrors.newPassword ?? null}
                  autoComplete="new-password"
                  placeholder="Minimal 8 karakter"
                  helper="Kata sandi baru harus berbeda dari kata sandi saat ini."
                />
                <PasswordFieldInput
                  id="confirm-password"
                  label="Konfirmasi Kata Sandi Baru"
                  value={form.confirmPassword}
                  onChange={(value) => updateField("confirmPassword", value)}
                  visible={visible.confirmPassword}
                  onToggleVisible={() => toggleVisible("confirmPassword")}
                  error={fieldErrors.confirmPassword ?? null}
                  autoComplete="new-password"
                  placeholder="Ulangi kata sandi baru"
                />
              </div>

              <div className="flex items-start gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface-2)] px-3 py-2.5 text-[12px] text-[var(--text-muted)]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span>
                  Setelah kata sandi berhasil diubah, sesi di semua perangkat akan diakhiri dan Anda perlu masuk
                  kembali menggunakan kata sandi baru.
                </span>
              </div>

              {formError ? (
                <div
                  role="alert"
                  className="rounded-[10px] border border-[var(--danger)]/30 bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]"
                >
                  {formError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button type="submit" variant="primary" loading={mutation.isPending} disabled={mutation.isPending}>
                  {mutation.isPending ? null : <KeyRound className="h-4 w-4" aria-hidden="true" />}
                  Simpan Kata Sandi
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PasswordFieldInput({
  id,
  label,
  value,
  onChange,
  visible,
  onToggleVisible,
  error,
  autoComplete,
  placeholder,
  helper,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggleVisible: () => void;
  error: string | null;
  autoComplete: string;
  placeholder: string;
  helper?: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : helper ? `${id}-helper` : undefined}
          className="pr-11"
        />
        <button
          type="button"
          onClick={onToggleVisible}
          className="focus-ring absolute right-1 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
          aria-label={visible ? `Sembunyikan ${label.toLowerCase()}` : `Tampilkan ${label.toLowerCase()}`}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>
      {error ? (
        <p id={`${id}-error`} className="text-[12px] font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : helper ? (
        <p id={`${id}-helper`} className="text-[12px] text-[var(--text-muted)]">
          {helper}
        </p>
      ) : null}
    </div>
  );
}
