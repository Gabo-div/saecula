import type { ReactNode } from 'react';

import { XStack } from '@/components/box';
import { Landing } from '@/components/Landing';
import { BIRD_IN_PORTRAIT, PhoenixAvatar } from '@/components/Phoenix';
import { IconButton, Text } from '@/components/ui';
import { useAppTheme } from '@/store/themeStore';

// The phoenix's portrait + screen title. When onBack is given the portrait is
// replaced by a back chevron, so pushed sub-screens get a consistent way back.
// `glass` is for a header that lies over a picture.
export function ScreenHeader({
  title,
  right,
  onBack,
  backTestID = 'screen-back',
  glass = false,
}: {
  title: string;
  right?: ReactNode;
  onBack?: () => void;
  backTestID?: string;
  glass?: boolean;
}) {
  const c = useAppTheme();
  return (
    <XStack items="center" gap="$3" px="$4" py="$2">
      {onBack ? (
        <IconButton icon="chevron-left" testID={backTestID} tone={glass ? 'glass' : 'card'} onPress={onBack} />
      ) : (
        <Landing size={44} bird={BIRD_IN_PORTRAIT}>
          <PhoenixAvatar />
        </Landing>
      )}
      <Text
        flex={1}
        color={glass ? '#ffffff' : c.text}
        fontSize={22}
        lineHeight={27}
        fontWeight="700"
        letterSpacing={-0.2}
        numberOfLines={2}
      >
        {title}
      </Text>
      {right && <XStack gap="$2">{right}</XStack>}
    </XStack>
  );
}
