import type { Metadata } from "next";
import { AuthShell } from "@/components/auth-shell";
import { SignUpFooterLink, SignUpForm } from "@/components/auth/signup-form";

export const metadata: Metadata = { title: "Criar conta" };

export default function SignUpPage() {
  return (
    <AuthShell
      title="Crie sua conta"
      subtitle="Em seguida você cadastra sua empresa ou entra na equipe com o código do gestor."
      footer={<SignUpFooterLink />}
    >
      <SignUpForm />
    </AuthShell>
  );
}
