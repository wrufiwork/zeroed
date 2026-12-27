import { router } from 'expo-router';
import { Screen, Panel } from './Screen';
import { EmptyState } from '@/ui';

/** Shown for a deleted item, a bad link, or something you are not allowed to see. */
export function NotFound({ what }: { what: string }) {
  return (
    <Screen back>
      <Panel>
        <EmptyState title={`This ${what} is not available`} body={`It may have been deleted, or you are not part of it. Ask someone in it to add you.`}
          action={{ label: 'Go home', onPress: () => router.replace('/home') }} />
      </Panel>
    </Screen>
  );
}
