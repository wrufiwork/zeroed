import { useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { Archive, Ban, Camera, CloudUpload, Download, FileSpreadsheet, FileText, Scale, ScrollText, Shield, Smartphone, LogOut, MonitorSmartphone, Moon, RotateCcw, Trash2, Wallet } from 'lucide-react-native';
import { deleteAccount, isRemote, resetDemo, setUsername, signOut, updateProfile } from '@/data/api';
import { Pressable } from '@/ui/Pressable';
import { useIsGuest, useMe } from '@/data/hooks';
import { CurrencySheet } from '@/components/Pickers';
import { Panel, Screen } from '@/components/Screen';
import { useTabInset } from '@/components/AppShell';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Avatar, Button, Confirm, ListRow, SectionHeader, Segmented, Sheet, Text, TextField } from '@/ui';
import { PushRow } from '@/components/PushControls';

// S25
export default function Account() {
  const { c, preference, setOverride } = useTheme();
  const me = useMe();
  const guest = useIsGuest();
  const inset = useTabInset();
  const [name, setName] = useState(me?.name ?? '');
  const [pay, setPay] = useState({ paypal: me?.payHandles?.paypal ?? '', venmo: me?.payHandles?.venmo ?? '', upi: me?.payHandles?.upi ?? '', other: me?.payHandles?.other ?? '' });
  const [payMsg, setPayMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [username, setUsernameText] = useState(me?.username ?? '');
  const [userMsg, setUserMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sheet, setSheet] = useState<null | 'currency' | 'delete' | 'logout' | 'logout-me' | 'logout-all' | 'reset'>(null);
  if (!me) return null;
  const savePay = async () => {
    setPayMsg(null);
    const clean = Object.fromEntries(Object.entries(pay).map(([k, v]) => [k, v.trim().replace(/^@/, '')]).filter(([, v]) => v));
    try { await updateProfile({ payHandles: clean }); setPayMsg({ ok: true, text: 'Saved. Friends see these when they settle up with you.' }); }
    catch (e) { setPayMsg({ ok: false, text: (e as Error).message }); }
  };
  const saveUsername = async () => {
    const u = username.trim().replace(/^@/, '');
    if (u === (me?.username ?? '')) return;
    try { await setUsername(u); setUserMsg({ ok: true, text: u ? `Saved. Friends can find you as @${u}.` : 'Username removed.' }); }
    catch (e) { setUserMsg({ ok: false, text: (e as Error).message }); }
  };
  const saveName = async () => { setError(''); try { await updateProfile({ name }); } catch (e) { setError((e as Error).message); } };

  return (
    <Screen big title="Account" bottomInset={inset}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
        <Pressable onPress={() => router.push('/photo')} accessibilityRole="button" accessibilityLabel={me.avatarUrl ? 'Change your photo' : 'Add a photo'} ring={44}>
          <Avatar name={me.name} size={88} uri={me.avatarUrl} />
          <View style={{ position: 'absolute', right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: c.accent,
            alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.bg }}>
            <Camera size={16} color={c.onAccent} />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text variant="lg">{me.name}</Text>
          {me.username ? <Text variant="sm" tone="accent">{`@${me.username}`}</Text> : null}
          <Text variant="sm" tone="muted">{guest ? 'Guest account on this device' : me.email ?? 'No email'}</Text>
        </View>
      </View>
      {guest ? (
        <Panel padded>
          <View style={{ paddingVertical: space[3], gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <CloudUpload size={22} color={c.accentText} /><Text variant="label" style={{ flex: 1 }}>Save your account</Text>
            </View>
            <Text variant="sm" tone="muted">You are using zeroed as a guest. Add an email and password so you can get your groups back if you lose this phone, and log in on other devices.</Text>
            <Button label="Add email and password" variant="primary" onPress={() => router.push('/save-account')} />
          </View>
        </Panel>
      ) : null}
      <Panel padded>
        <View style={{ paddingVertical: space[3], gap: space[3] }}>
          <TextField label="Your name" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} error={error || undefined} maxLength={80} />
          <TextField label="Username" value={username} onChangeText={(t) => { setUsernameText(t.replace(/\s/g, '').toLowerCase()); setUserMsg(null); }}
            autoCapitalize="none" autoCorrect={false} placeholder="ali_khan" maxLength={21}
            helper={userMsg ? undefined : 'Friends can find you by it. 3 to 20 letters, numbers, dots or underscores.'}
            error={userMsg && !userMsg.ok ? userMsg.text : undefined}
            onBlur={saveUsername} onSubmitEditing={saveUsername} />
          {userMsg?.ok ? <Text variant="xs" tone="success" accessibilityLiveRegion="polite">{userMsg.text}</Text> : null}
        </View>
      </Panel>

      <PushRow />
      <Panel>
        <SectionHeader title="Preferences" />
        <ListRow title="Main currency" subtitle={me.defaultCurrency} leading={<Wallet size={22} color={c.text} />} chevron onPress={() => setSheet('currency')} />
        <View style={{ paddingHorizontal: space[4], paddingVertical: space[3], gap: space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Moon size={22} color={c.text} /><Text variant="label">Appearance</Text>
          </View>
          <Segmented value={preference} onChange={(v) => setOverride(v === 'system' ? null : v)}
            options={[{ value: 'system', label: 'Match phone' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </View>
      </Panel>

      <Panel>
        <SectionHeader title="How friends can pay you" />
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[4], gap: space[4] }}>
          <Text variant="sm" tone="muted">Optional. When someone settles up with you, zeroed opens their app with the amount filled in. Money never goes through zeroed.</Text>
          <TextField label="PayPal.me name" value={pay.paypal} onChangeText={(t) => setPay((p) => ({ ...p, paypal: t }))} autoCapitalize="none" placeholder="yourname" />
          <TextField label="Venmo username" value={pay.venmo} onChangeText={(t) => setPay((p) => ({ ...p, venmo: t }))} autoCapitalize="none" placeholder="your-name" />
          <TextField label="UPI ID" value={pay.upi} onChangeText={(t) => setPay((p) => ({ ...p, upi: t }))} autoCapitalize="none" placeholder="name@bank" />
          <TextField label="Other: bank, Raast, JazzCash, Easypaisa" value={pay.other} onChangeText={(t) => setPay((p) => ({ ...p, other: t }))} maxLength={120}
            placeholder="Raast ID or account number" helper="Shown to friends as text they can copy." />
          {payMsg ? <Text variant="sm" tone={payMsg.ok ? 'success' : 'danger'} accessibilityLiveRegion="polite">{payMsg.text}</Text> : null}
          <Button label="Save payment details" variant="secondary" onPress={savePay} />
        </View>
      </Panel>

      <Panel>
        <SectionHeader title="Your data" />
        {Platform.OS === 'web' && <ListRow title="Get the Android app" subtitle="zeroed.apk, free" leading={<Smartphone size={22} color={c.text} />} chevron onPress={() => router.push('/download')} />}
        <ListRow title="Import from Splitwise" subtitle="Bring a group across with every balance" leading={<FileSpreadsheet size={22} color={c.text} />} chevron onPress={() => router.push('/import')} />
        <ListRow title="Export everything" subtitle="A spreadsheet file of every expense" leading={<Download size={22} color={c.text} />} chevron onPress={() => router.push('/export')} />
        <ListRow title="Blocked people" subtitle="See and unblock people you blocked" leading={<Ban size={22} color={c.text} />} chevron onPress={() => router.push('/blocked')} />
        <ListRow title="Deleted items" subtitle="Bring back an expense or group" leading={<Archive size={22} color={c.text} />} chevron onPress={() => router.push('/deleted')} />
        {!isRemote && <ListRow title="Reset the demo data" subtitle="Puts the sample groups back as they started" leading={<RotateCcw size={22} color={c.text} />} onPress={() => setSheet('reset')} />}
      </Panel>

      <Panel>
        <ListRow title="Log out" leading={<LogOut size={22} color={c.text} />} onPress={() => setSheet(guest ? 'logout' : 'logout-me')} />
        {isRemote && !guest && <ListRow title="Log out on every device" subtitle="Phones, tablets and browsers" leading={<MonitorSmartphone size={22} color={c.text} />}
          onPress={() => setSheet('logout-all')} />}
        <ListRow title="Delete my account" destructive leading={<Trash2 size={22} color={c.danger} />} onPress={() => setSheet('delete')} />
      </Panel>
      <Panel>
        <SectionHeader title="About and legal" />
        <ListRow title="Privacy Policy" leading={<Shield size={22} color={c.text} />} chevron onPress={() => router.push('/privacy')} />
        <ListRow title="Terms of Service" subtitle="Includes price and refunds" leading={<ScrollText size={22} color={c.text} />} chevron onPress={() => router.push('/terms')} />
        <ListRow title="How to delete your data" leading={<FileText size={22} color={c.text} />} chevron onPress={() => router.push('/delete-data')} />
        <ListRow title="Open-source licences" leading={<Scale size={22} color={c.text} />} chevron onPress={() => router.push('/licenses')} />
      </Panel>
      <Text variant="xs" tone="faint" align="center">zeroed is free to use. No ads, no paid tier.</Text>

      <CurrencySheet visible={sheet === 'currency'} value={me.defaultCurrency} onClose={() => setSheet(null)}
        onPick={async (x) => { await updateProfile({ defaultCurrency: x }); setSheet(null); }} />
      <Sheet visible={sheet === 'logout'} title="Log out of the guest account?" onClose={() => setSheet(null)}>
        <Text tone="muted">A guest account has no email or password, so you cannot log back in to it. Save your account first to keep your groups.</Text>
        <Button label="Save my account first" variant="primary" full onPress={() => { setSheet(null); router.push('/save-account'); }} />
        <Button label="Log out anyway" variant="danger" full onPress={async () => { setSheet(null); await signOut(); router.replace('/welcome'); }} />
        <Button label="Cancel" variant="ghost" full onPress={() => setSheet(null)} />
      </Sheet>
      <Confirm visible={sheet === 'logout-me'} title="Log out?" action="Log out" onClose={() => setSheet(null)}
        body="Your groups and expenses stay saved. Log back in any time with your email and password."
        onConfirm={async () => { await signOut(); router.replace('/welcome'); }} />
      <Confirm visible={sheet === 'logout-all'} title="Log out on every device?" action="Log out everywhere" onClose={() => setSheet(null)}
        body="You will be logged out on this phone and every other phone, tablet and browser. Nothing is deleted."
        onConfirm={async () => { await signOut(true); router.replace('/welcome'); }} />
      <Confirm visible={sheet === 'reset'} title="Reset the demo data?" action="Reset" danger onClose={() => setSheet(null)}
        body="Everything you added in the demo is removed and the sample groups come back as they started."
        onConfirm={async () => { await resetDemo(); router.replace('/welcome'); }} />
      <Sheet visible={sheet === 'delete'} title="Delete your account?" onClose={() => setSheet(null)}>
        <Text tone="muted">Your name and email are removed. Amounts stay in your friends&apos; groups as &quot;Deleted user&quot;, so their balances still add up. This cannot be undone.</Text>
        <Button label="Delete my account" variant="danger" full loading={deleting} onPress={async () => {
          if (deleting) return;
          setDeleting(true);
          try { await deleteAccount(); router.replace('/welcome'); } catch (e) { setError((e as Error).message); setSheet(null); }
          setDeleting(false);
        }} />
        <Button label="Keep my account" variant="ghost" full onPress={() => setSheet(null)} />
      </Sheet>
    </Screen>
  );
}
