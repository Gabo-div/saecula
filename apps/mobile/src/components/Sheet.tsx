import type { ReactNode } from 'react';
import { Modal } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { View, XStack, YStack } from '@/components/box';
import { IconButton, Text } from '@/components/ui';
import { useKeyboardInset } from '@/lib/useKeyboardInset';
import { useAppTheme } from '@/store/themeStore';

// Bottom sheet: a dimmed scrim with a rounded panel sliding up from the bottom.
// Tapping the scrim closes it; taps inside the panel do not. `statusBarTranslucent`
// makes the scrim cover the status-bar area on Android too (otherwise the
// notification bar stays bright above the dim overlay). A `title` adds the
// standard header with its close button.
export function Sheet({
  visible,
  onClose,
  children,
  title,
  onBack,
  maxHeight,
  padBottom = 16,
  avoidKeyboard = false,
  onShow,
}: {
  visible: boolean;
  onClose: () => void;
  children: ReactNode;
  title?: string;
  onBack?: () => void;
  maxHeight?: number | string;
  padBottom?: number;
  avoidKeyboard?: boolean;
  onShow?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const c = useAppTheme();
  const keyboard = useKeyboardInset();

  const panel = (
    <YStack
      bg={c.sheet}
      borderTopLeftRadius={30}
      borderTopRightRadius={30}
      borderTopWidth={1}
      borderColor={c.border}
      maxH={maxHeight as never}
      pb={insets.bottom + padBottom}
      onPress={(e) => e.stopPropagation()}
    >
      <View self="center" mt={10} mb={title ? 6 : 14} width={38} height={4} rounded={2} bg={c.raised} />
      {title && (
        <XStack items="center" gap="$3" px="$4" pb="$3">
          {onBack && <IconButton icon="chevron-left" tone="raised" onPress={onBack} />}
          <Text flex={1} color={c.text} fontSize={20} fontWeight="700" numberOfLines={1}>
            {title}
          </Text>
          <IconButton icon="close" tone="raised" onPress={onClose} />
        </XStack>
      )}
      {children}
    </YStack>
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
      onShow={onShow}
    >
      <View flex={1} bg={c.scrim} justify="flex-end" pb={avoidKeyboard ? keyboard : 0} onPress={onClose}>
        {panel}
      </View>
    </Modal>
  );
}
