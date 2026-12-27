import { LegalPage } from '@/components/Legal';
import { PRIVACY } from '@/lib/legal';

export default function Privacy() {
  return <LegalPage title="Privacy Policy" intro="What zeroed collects, why, who processes it, and your choices." sections={PRIVACY} />;
}
