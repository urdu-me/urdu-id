import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { memberships, organizations } from "@/db/app-schema";
import type { Membership, Organization } from "@/db/app-schema";
import { auth } from "./auth";

export const getServerSession = cache(async () => {
  return auth.api.getSession({ headers: await headers() });
});

export type MemberContext = {
  userId: string;
  userName: string;
  userEmail: string;
  membership: Membership;
  organization: Organization;
};

/** Contexto do usuário logado + empresa + papel. `null` se não logado ou sem empresa. */
export const getMemberContext = cache(async (): Promise<MemberContext | null> => {
  const session = await getServerSession();
  if (!session) return null;

  const rows = await db
    .select({ membership: memberships, organization: organizations })
    .from(memberships)
    .innerJoin(organizations, eq(memberships.orgId, organizations.id))
    .where(eq(memberships.userId, session.user.id))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  return {
    userId: session.user.id,
    userName: session.user.name,
    userEmail: session.user.email,
    membership: row.membership,
    organization: row.organization,
  };
});

/** Exige login. Redireciona para /entrar. */
export async function requireUser() {
  const session = await getServerSession();
  if (!session) redirect("/entrar");
  return session;
}

/** Exige login + empresa ativa. Redireciona para /onboarding quando falta empresa. */
export async function requireMember(): Promise<MemberContext> {
  await requireUser();
  const ctx = await getMemberContext();
  if (!ctx || !ctx.membership.active) redirect("/onboarding");
  return ctx;
}

/** Exige papel de gestor (admin ou dono). */
export async function requireManager(): Promise<MemberContext> {
  const ctx = await requireMember();
  if (ctx.membership.role !== "owner" && ctx.membership.role !== "admin") redirect("/ponto");
  return ctx;
}

/** Exige papel de dono. */
export async function requireOwner(): Promise<MemberContext> {
  const ctx = await requireMember();
  if (ctx.membership.role !== "owner") redirect("/admin");
  return ctx;
}

export function isManager(ctx: Pick<MemberContext, "membership"> | null): boolean {
  return ctx?.membership.role === "owner" || ctx?.membership.role === "admin";
}

/**
 * Versão para Route Handlers: devolve o contexto ou `null` (sem redirecionar).
 */
export async function getApiMemberContext(): Promise<MemberContext | null> {
  const ctx = await getMemberContext();
  if (!ctx || !ctx.membership.active) return null;
  return ctx;
}
