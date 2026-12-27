import { Linking, Platform, View } from 'react-native';
import { router } from 'expo-router';
import Svg, { Path, Rect } from 'react-native-svg';
import { Download, Globe } from 'lucide-react-native';
import { APP_URL } from '@/lib/invite';
import { DOWNLOAD_QR, DOWNLOAD_URL } from '@/lib/downloadQr';
import { Panel, Screen } from '@/components/Screen';
import { LegalLinks } from '@/components/Legal';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Mark, Text } from '@/ui';

// The page to share for the Android app: zeroed-gamma.vercel.app/download.
// The APK is served from this site as /zeroed.apk (see vercel.json headers).
const APK = `${APP_URL}/zeroed.apk`;
const APK_SIZE = 'About 28 MB';

export default function DownloadPage() {
  const { c } = useTheme();
  const get = () => (Platform.OS === 'web' ? globalThis.location.assign('/zeroed.apk') : Linking.openURL(APK));
  return (
    <Screen title="">
      <View style={{ alignItems: 'center', gap: space[4], paddingTop: space[6] }}>
        <Mark size={72} />
        <Text variant="display" align="center" accessibilityRole="header">zeroed for Android</Text>
        <Text tone="muted" align="center">Split costs with friends. Free to use, no ads.</Text>
      </View>
      <Button label="Download zeroed.apk" variant="primary" size="lg" full icon={<Download size={20} color={c.onAccent} />} onPress={get} />
      <Text variant="xs" tone="muted" align="center">{`${APK_SIZE}. Android 7 or newer.`}</Text>

      <Panel padded>
        <View style={{ paddingVertical: space[3], gap: space[3] }}>
          <Text variant="label">Installing</Text>
          <Text variant="sm">1. Tap Download, then open zeroed.apk when it finishes.</Text>
          <Text variant="sm">2. If Android asks, allow installs from your browser for this one time.</Text>
          <Text variant="sm">3. If Play Protect says it does not recognise the app, tap More details, then Install anyway. It is not on the Play Store yet, so Google has not scanned it.</Text>
          <Text variant="sm">4. Open zeroed and sign up, log in, or continue as a guest.</Text>
        </View>
      </Panel>

      <Panel padded>
        <View style={{ alignItems: 'center', paddingVertical: space[4], gap: space[3] }}>
          <Text variant="label">On a computer? Scan this with your phone</Text>
          <View style={{ padding: 12, backgroundColor: '#FFFFFF', borderRadius: 12 }} accessible accessibilityRole="image" accessibilityLabel={`QR code for ${DOWNLOAD_URL}`}>
            <Qr size={200} />
          </View>
          <Text variant="xs" tone="muted">{DOWNLOAD_URL.replace(/^https:\/\//, '')}</Text>
        </View>
      </Panel>

      <Button label="Use zeroed in the browser instead" variant="ghost" full icon={<Globe size={18} color={c.text} />} onPress={() => router.replace('/')} />
      <LegalLinks />
    </Screen>
  );
}

// One path for all dark cells: no seams between squares, sharp at any size.
const QR_PATH = DOWNLOAD_QR.flatMap((row, y) => [...row].map((b, x) => (b === '1' ? `M${x} ${y}h1v1h-1z` : ''))).join('');

function Qr({ size }: { size: number }) {
  const n = DOWNLOAD_QR.length;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}>
      <Rect x={0} y={0} width={n} height={n} fill="#FFFFFF" />
      <Path d={QR_PATH} fill="#0B0B0F" />
    </Svg>
  );
}
