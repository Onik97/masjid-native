import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { searchMosques } from '@/features/masjidbox/api';
import { SULEYMANIYE, useMosques } from '@/features/mosques/store';
import { useScheme } from '@/features/settings/store';
import { THEME } from '@/lib/theme';
import { useQuery } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { MapPinIcon, SearchIcon, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';

/** Find a mosque by name through Masjidbox, or on a map near the phone. */
export default function Add() {
  const { mosques, add } = useMosques();
  const scheme = useScheme();
  const [text, setText] = useState('');
  const [query, setQuery] = useState('');

  // Search as the user types, but not on every keystroke.
  useEffect(() => {
    const id = setTimeout(() => setQuery(text.trim()), 300);
    return () => clearTimeout(id);
  }, [text]);

  const search = useQuery({
    queryKey: ['search', query],
    queryFn: () => searchMosques(query),
    enabled: query.length >= 2,
    staleTime: 5 * 60_000,
  });

  // Masjidbox's search never returns Suleymaniye, so it is matched here by name.
  const results = [
    ...(query.length >= 2 && SULEYMANIYE.name.toLowerCase().includes(query.toLowerCase())
      ? [{ ...SULEYMANIYE, address: 'Hackney, London' }]
      : []),
    ...(search.data ?? []).map((m) => ({ id: m.id, name: m.name, address: m.address, masjid: m.id })),
  ];
  const added = new Set(mosques.flatMap((m) => [m.id, m.masjid]));

  return (
    <View className="bg-background flex-1">
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Mosque name',
            autoCapitalize: 'none',
            autoFocus: true,
            // The Android search field defaults to dark text, invisible on the black app bar.
            textColor: THEME[scheme].foreground,
            hintTextColor: THEME[scheme].mutedForeground,
            headerIconColor: THEME[scheme].foreground,
            onChangeText: (e) => setText(e.nativeEvent.text),
          },
        }}
      />
      <FlatList
        data={results}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        ListHeaderComponent={
          !text.trim() ? (
            <Row
              icon={MapPinIcon}
              title="Mosques near you"
              subtitle="Find them on a map"
              onPress={() => router.push('/nearby')}
            />
          ) : undefined
        }
        ListEmptyComponent={
          <View className="items-center gap-3 px-8 pt-24">
            <Icon as={SearchIcon} className="text-muted-foreground size-12" />
            <Text className="text-muted-foreground text-center text-base">
              {search.isFetching
                ? 'Searching…'
                : search.isError
                  ? search.error.message
                  : query.length >= 2 && search.isSuccess
                    ? 'No mosques by that name on Masjidbox.'
                    : 'Search for a mosque by name'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const already = added.has(item.id);
          return (
            <Row
              title={item.name}
              subtitle={item.address}
              trailing={already ? 'Added' : undefined}
              disabled={already}
              onPress={() => {
                add({ id: item.id, name: item.name, masjid: item.masjid });
                router.back();
              }}
            />
          );
        }}
      />
    </View>
  );
}

function Row({
  title,
  subtitle,
  trailing,
  icon,
  disabled,
  onPress,
}: {
  title: string;
  subtitle: string;
  trailing?: string;
  icon?: LucideIcon;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      android_ripple={{}}
      className="min-h-16 flex-row items-center gap-4 px-5 py-3">
      {icon && <Icon as={icon} className="text-muted-foreground size-5" />}
      <View className="flex-1">
        <Text
          numberOfLines={1}
          className={disabled && !trailing ? 'text-muted-foreground text-base' : 'text-base'}>
          {title}
        </Text>
        {!!subtitle && (
          <Text numberOfLines={2} className="text-muted-foreground text-sm">
            {subtitle}
          </Text>
        )}
      </View>
      {trailing && <Text className="text-muted-foreground text-sm">{trailing}</Text>}
    </Pressable>
  );
}
