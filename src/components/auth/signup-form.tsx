"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldHint, Input, Label } from "@/components/ui/form";
import { authClient } from "@/lib/auth-client";
import { signUpErrorMessage } from "@/lib/auth-errors";

export function SignUpForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError("Informe seu nome completo.");
      return;
    }
    if (!email.trim()) {
      setError("Informe seu e-mail.");
      return;
    }
    if (password.length < 8) {
      setError("A senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirm) {
      setError("As senhas não conferem.");
      return;
    }

    setLoading(true);
    try {
      const { error: authError } = await authClient.signUp.email({
        name: cleanName,
        email: email.trim().toLowerCase(),
        password,
      });
      if (authError) {
        setError(signUpErrorMessage(authError));
        return;
      }
      router.replace("/onboarding");
      router.refresh();
    } catch {
      setError("Não foi possível conectar ao servidor. Verifique sua internet e tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error ? <Alert tone="error">{error}</Alert> : null}

      <Field>
        <Label htmlFor="name">Nome completo</Label>
        <Input
          id="name"
          name="name"
          autoComplete="name"
          placeholder="Maria Silva"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          autoFocus
        />
      </Field>

      <Field>
        <Label htmlFor="email">E-mail</Label>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="voce@empresa.com.br"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </Field>

      <Field>
        <Label htmlFor="password">Senha</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Mínimo de 8 caracteres"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-12"
            required
            minLength={8}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute top-1/2 right-1.5 flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
            aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
          >
            {showPassword ? <EyeOff className="size-4.5" /> : <Eye className="size-4.5" />}
          </button>
        </div>
        <FieldHint>Use uma senha que você não usa em outros sites.</FieldHint>
      </Field>

      <Field>
        <Label htmlFor="confirm">Confirmar senha</Label>
        <Input
          id="confirm"
          name="confirm"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Repita a senha"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={confirm.length > 0 && confirm !== password}
          required
        />
      </Field>

      <p className="border-l-2 border-brand-500 bg-brand-50/70 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
        Ao criar a conta, você concorda com o tratamento dos seus dados para autenticação e registro de ponto,
        conforme a LGPD. O mapa facial só será coletado depois, com consentimento específico na tela de cadastro do
        rosto.
      </p>

      <Button type="submit" size="lg" loading={loading} className="w-full">
        {!loading ? <UserPlus className="size-4.5" /> : null}
        Criar conta
      </Button>
    </form>
  );
}

export function SignUpFooterLink() {
  return (
    <>
      Já tem uma conta?{" "}
      <Link href="/entrar" className="font-semibold text-brand-700 hover:text-brand-800">
        Entrar
      </Link>
    </>
  );
}
