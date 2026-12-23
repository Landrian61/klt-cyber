import { MembersDirectory } from '@/components/directory/members-screen';

// Community tab (SRS M1-01, spec 0035, AC-2): the member directory of spec
// 0022, inside the tab layout's top and bottom bars.
export default function CommunityTab() {
  return <MembersDirectory embedded />;
}
