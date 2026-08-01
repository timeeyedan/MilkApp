import { Redirect } from 'expo-router';
import { useAuthStore } from '../src/stores/authStore';

export default function Index() {
  const session = useAuthStore((state) => state.session);

  return <Redirect href={session ? '/dashboard' : '/login'} />;
}
