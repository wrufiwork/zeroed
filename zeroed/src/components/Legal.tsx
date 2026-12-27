import { View } from 'react-native';
import { Link } from 'expo-router';
import { MIN_AGE, OWNER, UPDATED, contactLine, type Section } from '@/lib/legal';
import { space } from '@/theme/tokens';
import { Text } from '@/ui';
import { Panel, Screen } from './Screen';

/** A policy page: title, date, sections, and who to contact. Readable without signing in. */
export function LegalPage({ title, intro, sections, extra }: { title: string; intro?: string; sections: Section[]; extra?: Record<string, string[]> }) {
  return (
    <Screen back title={title}>
      <Text variant="sm" tone="muted">{`Last updated ${UPDATED}. ${intro ?? ''}`.trim()}</Text>
      {sections.map((s) => {
        const paras = [...s.p, ...(extra?.[s.h] ?? [])];
        return (
          <Panel key={s.h} padded>
            <View style={{ paddingVertical: space[3], gap: space[2] }}>
              <Text variant="label" accessibilityRole="header">{s.h}</Text>
              {paras.map((p, i) => <Text key={i} variant="sm">{p}</Text>)}
            </View>
          </Panel>
        );
      })}
      <Panel padded>
        <View style={{ paddingVertical: space[3], gap: space[2] }}>
          <Text variant="label" accessibilityRole="header">Contact</Text>
          <Text variant="sm">{`zeroed is run by ${OWNER}. ${contactLine()}`}</Text>
        </View>
      </Panel>
      <LegalLinks />
    </Screen>
  );
}

const LINKS = [
  { href: '/privacy', label: 'Privacy' },
  { href: '/terms', label: 'Terms' },
  { href: '/delete-data', label: 'Delete your data' },
  { href: '/licenses', label: 'Licences' },
] as const;

/** Small row of policy links, for the foot of public pages. Real links: keyboard and right-click work on the web. */
export function LegalLinks() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[4], paddingVertical: space[2] }}>
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} asChild>
          <Text variant="xs" tone="muted" style={{ textDecorationLine: 'underline', paddingVertical: space[2] }}>{l.label}</Text>
        </Link>
      ))}
    </View>
  );
}

/** The line under sign-up and guest buttons: what continuing means, with the two documents linked. */
export function ConsentNote({ action }: { action: string }) {
  return (
    <Text variant="xs" tone="muted" align="center">
      {`By tapping ${action}, you agree to the `}
      <Link href="/terms" asChild><Text variant="xs" tone="muted" style={{ textDecorationLine: 'underline' }}>Terms</Text></Link>
      {' and '}
      <Link href="/privacy" asChild><Text variant="xs" tone="muted" style={{ textDecorationLine: 'underline' }}>Privacy Policy</Text></Link>
      {`, and confirm you are ${MIN_AGE} or older.`}
    </Text>
  );
}
