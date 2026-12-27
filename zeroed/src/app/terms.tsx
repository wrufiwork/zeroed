import { LegalPage } from '@/components/Legal';
import { TERMS } from '@/lib/legal';

export default function Terms() {
  return <LegalPage title="Terms of Service" intro="The rules for using zeroed, including price and refunds." sections={TERMS} />;
}
