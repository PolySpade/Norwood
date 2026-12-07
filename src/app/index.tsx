import { Redirect } from 'expo-router';

/** `/` has no screen of its own; the app opens on Today. */
export default function Index() {
  return <Redirect href="/today" />;
}
