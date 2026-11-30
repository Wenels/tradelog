import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In | TradeLog",
};

type LoginPageProps = {
  searchParams: Promise<{ next?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = params.next ?? "/";
  const initialError =
    params.error === "auth_callback_failed"
      ? "Email confirmation link expired or invalid. Please sign in or request a new link."
      : undefined;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-zinc-950 px-4 py-12">
      <LoginForm nextPath={nextPath} initialError={initialError} />
    </main>
  );
}
