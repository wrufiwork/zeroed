import { LegalPage } from '@/components/Legal';
import { CONTACT_EMAIL, DELETION, contactLine } from '@/lib/legal';

// Linked from the Play Store listing too: how to delete an account and its data, with or without the app.
const noLogin = CONTACT_EMAIL
  ? `Email ${CONTACT_EMAIL} from the email address on your account and ask us to delete it. We confirm by email and delete it within 30 days. Guest accounts have no email, so they can only be deleted in the app.`
  : contactLine();

export default function DeleteData() {
  return <LegalPage title="Delete your data" intro="How to delete your zeroed account and what happens to your data." sections={DELETION}
    extra={{ 'If you cannot log in': [noLogin] }} />;
}
