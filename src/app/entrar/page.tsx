import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { LoginFooterLink, LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <AuthShell
      title="Bem-vindo de volta"
      subtitle="Entre para registrar o ponto e acompanhar o seu histórico."
      footer={<LoginFooterLink />}
    >
      <LoginForm />
    </AuthShell>
  );
}
