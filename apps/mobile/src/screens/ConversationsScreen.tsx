import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, FlatList } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Spinner, View, XStack, YStack } from '@/components/box';
import { deleteConversation, listConversations } from '@/api/chat';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Phoenix } from '@/components/Phoenix';
import { IconButton, Text } from '@/components/ui';
import type { AskStackParamList } from '@/navigation/RootTabs';
import { useAppTheme } from '@/store/themeStore';
import type { ChatConversation } from '@/types/api';

type Props = NativeStackScreenProps<AskStackParamList, 'Conversations'>;

export function ConversationsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const { t } = useTranslation();

  const [items, setItems] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    listConversations()
      .then((res) => setItems(res.conversations))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  useFocusEffect(load);

  const remove = (id: string) => {
    Alert.alert(t('chat.deleteConfirm'), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          setItems((prev) => prev.filter((x) => x.id !== id));
          void deleteConversation(id).catch(load);
        },
      },
    ]);
  };

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader
        title={t('chat.history')}
        onBack={() => navigation.goBack()}
        backTestID="chat-history-back"
        right={<IconButton icon="plus" onPress={() => navigation.navigate('Chat', {})} />}
      />

      {loading ? (
        <YStack flex={1} items="center" justify="center">
          <Spinner size="large" color={c.accent} />
        </YStack>
      ) : items.length === 0 ? (
        <YStack flex={1} items="center" justify="center" px="$6" gap="$4">
          <Phoenix pose="talk" size={160} />
          <Text color={c.muted} fontSize={16} text="center">
            {t('chat.emptyHistory')}
          </Text>
        </YStack>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(x) => x.id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 16 }}
          renderItem={({ item }) => (
            <XStack
              role="button"
              items="center"
              minH={60}
              pl={18}
              pr={8}
              gap={8}
              rounded={22}
              bg={c.bgElevated}
              onPress={() => navigation.navigate('Chat', { conversationId: item.id })}
              pressStyle={{ opacity: 0.75 }}
            >
              <Text color={c.text} fontSize={16} fontWeight="600" flex={1} numberOfLines={1}>
                {item.title || t('chat.newChat')}
              </Text>
              <IconButton icon="trash-can-outline" tone="plain" color={c.muted} onPress={() => remove(item.id)} />
            </XStack>
          )}
        />
      )}
    </View>
  );
}
