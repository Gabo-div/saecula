import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sendFeedback } from '@/api/client';
import { View, YStack } from '@/components/box';
import { Phoenix } from '@/components/Phoenix';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Field, PillButton, Text } from '@/components/ui';
import type { ProfileStackParamList } from '@/navigation/RootTabs';
import { useTabBarSpace } from '@/navigation/tabs';
import { useAppTheme } from '@/store/themeStore';

type Props = NativeStackScreenProps<ProfileStackParamList, 'Feedback'>;

export function FeedbackScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const space = useTabBarSpace();
  const c = useAppTheme();
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');

  const send = async () => {
    if (!message.trim()) return;
    setState('sending');
    try {
      await sendFeedback(message.trim());
      setState('sent');
    } catch {
      setState('failed');
    }
  };

  return (
    <View flex={1} bg={c.bg} pt={insets.top + 8}>
      <ScreenHeader title={t('feedback.title')} onBack={() => navigation.goBack()} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 16, paddingBottom: space, gap: 16 }}
      >
        {state === 'sent' ? (
          <YStack items="center" gap={12} testID="feedback-sent">
            <Phoenix pose="party" size={220} />
            <Text color={c.text} fontSize={20} fontWeight="700" text="center">
              {t('feedback.sent')}
            </Text>
          </YStack>
        ) : (
          <>
            <Text color={c.muted} fontSize={16} lineHeight={23}>
              {t('feedback.intro')}
            </Text>
            <Field
              testID="feedback-message"
              label={t('feedback.message')}
              value={message}
              onChangeText={setMessage}
              maxLength={4000}
              multiline
              textAlignVertical="top"
              style={{ height: 180, paddingTop: 16 }}
            />
            {state === 'failed' && (
              <Text color={c.error} fontSize={15}>
                {t('feedback.error')}
              </Text>
            )}
            <PillButton
              testID="feedback-send"
              label={t('feedback.send')}
              busy={state === 'sending'}
              onPress={() => void send()}
            />
          </>
        )}
      </ScrollView>
    </View>
  );
}
