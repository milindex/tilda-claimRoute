import { Button } from '@/components/ui/button';
import { logoutAction } from '@/lib/auth/actions';

export function LogoutButton() {
  return (
    <form action={logoutAction}>
      <Button type="submit" variant="outline" size="sm" className="min-h-11 text-sm md:min-h-8">
        Sign out
      </Button>
    </form>
  );
}
