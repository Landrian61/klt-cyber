import { Redirect } from 'expo-router';

// The member directory is the Community tab since spec 0035 (AC-3). This
// route stays so old links and notifications that open /members still land
// in the right place.
export default function MembersRedirect() {
  return <Redirect href="/(tabs)/community" />;
}
