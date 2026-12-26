import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { reportAnswer } from '@/api/client';
import { YStack } from '@/components/box';
import { Sheet } from '@/components/Sheet';
import { Field, PillButton, Text } from '@/components/ui';
import { useAppTheme } from '@/store/themeStore';

// Sends an answer of the assistant, and what was asked, to whoever runs the app.
export function ReportSheet({
  reported,
  onClose,
}: {
  reported: { question: string; answer: string };
  onClose: () => void;
}) {
  const c = useAppTheme();
  const { t } = useTranslation();
  const [message, setMessage] = useState('');
  const [state, setState] = useState<'writing' | 'sending' | 'sent' | 'failed'>('writing');

  const send = async () => {
    setState('sending');
    try {
      await reportAnswer({ ...reported, message: message.trim() });
      setState('sent');
    } catch {
      setState('failed');
    }
  };

  return (
    <Sheet visible onClose={onClose} title={t('chat.report')} avoidKeyboard>
      <YStack px="$4" pb={4} gap={16}>
        {state === 'sent' ? (
          <Text testID="report-sent" color={c.text} fontSize={17} lineHeight={24}>
            {t('chat.reported')}
          </Text>
        ) : (
          <>
            <Text color={c.muted} fontSize={16} lineHeight={23}>
              {t('chat.reportIntro')}
            </Text>
            <Field
              testID="report-message"
              label={t('chat.reportReason')}
              value={message}
              onChangeText={setMessage}
              maxLength={4000}
              multiline
              textAlignVertical="top"
              style={{ height: 110, paddingTop: 16 }}
            />
            {state === 'failed' && (
              <Text color={c.error} fontSize={15}>
                {t('feedback.error')}
              </Text>
            )}
            <PillButton
              testID="report-send"
              label={t('feedback.send')}
              busy={state === 'sending'}
              onPress={() => void send()}
            />
          </>
        )}
      </YStack>
    </Sheet>
  );
}
