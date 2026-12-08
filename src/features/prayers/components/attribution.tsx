import { Text } from '@/components/ui/text';
import { SULEYMANIYE, type Mosque } from '@/features/mosques/store';
import { useQueries } from '@tanstack/react-query';
import { Linking, View } from 'react-native';
import { masjidQuery } from '../queries';

/**
 * Masjidbox's terms: every screen that shows its times credits it, with each mosque's report and
 * claim links right there, not behind a menu.
 */
export function Attribution({ mosques }: { mosques: Mosque[] }) {
  const listed = mosques.filter((m): m is Mosque & { masjid: string } => !!m.masjid);
  const masjids = useQueries({ queries: listed.map((m) => masjidQuery(m.masjid)) });
  const suleymaniye = mosques.find((m) => m.id === SULEYMANIYE.id);

  return (
    <View className="mx-6 mt-4 gap-1">
      {listed.length > 0 && (
        <Text className="text-muted-foreground text-sm">
          Prayer times provided by <Link url="https://masjidbox.com">Masjidbox</Link>
        </Text>
      )}
      {listed.map((m, i) => {
        const links = masjids[i].data?.links;
        if (!links) return null;
        return (
          <Text key={m.id} className="text-muted-foreground text-sm">
            {m.name} · <Link url={links.report}>Report an error</Link>
            {links.claim && (
              <>
                {' · '}
                <Link url={links.claim}>Claim this masjid</Link>
              </>
            )}
          </Text>
        );
      })}
      {suleymaniye && (
        <Text className="text-muted-foreground text-sm">
          {suleymaniye.name} · Times from <Link url="https://www.suleymaniye.org">suleymaniye.org</Link>
        </Text>
      )}
    </View>
  );
}

function Link({ url, children }: { url: string; children: string }) {
  return (
    <Text
      accessibilityRole="link"
      onPress={() => Linking.openURL(url)}
      className="text-foreground text-sm font-medium underline">
      {children}
    </Text>
  );
}
