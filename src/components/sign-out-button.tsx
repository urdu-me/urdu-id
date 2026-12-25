"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export function SignOutButton({
  variant = "ghost",
  size = "sm",
  showLabel = true,
  className,
}: {
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
  showLabel?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    try {
      await authClient.signOut();
    } catch {
      // mesmo se a chamada falhar, seguimos para a tela de login
    }
    router.replace("/entrar");
    router.refresh();
    setLoading(false);
  }

  return (
    <Button
      variant={variant}
      size={size}
      loading={loading}
      onClick={handleSignOut}
      className={className}
      aria-label="Sair da conta"
      title="Sair da conta"
    >
      {!loading ? <LogOut className="size-4" /> : null}
      {showLabel ? "Sair" : null}
    </Button>
  );
}
