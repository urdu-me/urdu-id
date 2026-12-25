type AuthErrorLike = { code?: string; status?: number; message?: string } | null | undefined;

function messageFor(error: AuthErrorLike, fallback: string): string {
  if (error?.status === 429) {
    return "Muitas tentativas. Aguarde um minuto e tente novamente.";
  }
  switch (error?.code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "E-mail ou senha inválidos.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Já existe uma conta com este e-mail. Faça login.";
    case "PASSWORD_TOO_SHORT":
      return "A senha deve ter pelo menos 8 caracteres.";
    case "PASSWORD_TOO_LONG":
      return "A senha é muito longa.";
    case "INVALID_EMAIL":
      return "Informe um e-mail válido.";
    case "EMAIL_NOT_VERIFIED":
      return "Confirme seu e-mail antes de entrar.";
    default:
      return fallback;
  }
}

export function signInErrorMessage(error: AuthErrorLike): string {
  return messageFor(error, "Não foi possível entrar. Verifique os dados e tente novamente.");
}

export function signUpErrorMessage(error: AuthErrorLike): string {
  return messageFor(error, "Não foi possível criar a conta. Verifique os dados e tente novamente.");
}
