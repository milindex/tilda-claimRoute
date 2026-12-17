import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getSession, resolveNextPath } from '@/lib/auth/session';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = {
  title: 'Sign in',
};

interface LoginPageProps {
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextParam = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = resolveNextPath(nextParam);

  const session = await getSession();
  if (session) {
    redirect(nextPath);
  }

  return (
    <section
      aria-labelledby="login-heading"
      className="flex flex-col items-center justify-center py-6 md:py-12"
    >
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <span aria-hidden="true" className="inline-block size-2 rounded-full bg-primary" />
            ClaimRoute
          </p>
          <p className="text-sm text-muted-foreground">Claims triage workspace</p>
        </div>
        <Card className="w-full">
          <CardHeader>
            <CardTitle>
              <h1
                id="login-heading"
                className="text-[28px] font-semibold leading-tight tracking-[-0.01em] text-foreground"
              >
                Sign in
              </h1>
            </CardTitle>
            <CardDescription>Admin access to the claims triage workspace.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <LoginForm nextPath={nextPath} />
            <p className="text-center text-xs text-muted-foreground">
              Simulated admin access. All data is fictional.
            </p>
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
