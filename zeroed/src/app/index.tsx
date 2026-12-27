import { Redirect } from 'expo-router';
import { useMe } from '@/data/hooks';

export default function Index() {
  return <Redirect href={useMe() ? '/home' : '/welcome'} />;
}
