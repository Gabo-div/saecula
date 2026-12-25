import { Image } from 'react-native';

import { Spinner, XStack } from '@/components/box';
import { Text } from '@/components/ui';
import { useAppTheme } from '@/store/themeStore';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- no image module typings in this project
const LOGO = require('../../assets/google.png');

// Colours and logo as Google's branding rules ask, not our accent.
export function GoogleButton({
  label,
  onPress,
  busy = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  testID?: string;
}) {
  const light = useAppTheme().mode === 'light';
  const ink = light ? '#1F1F1F' : '#E3E3E3';
  return (
    <XStack
      testID={testID}
      role="button"
      minH={52}
      px="$5"
      rounded={26}
      items="center"
      justify="center"
      gap={12}
      borderWidth={1}
      borderColor={light ? '#747775' : '#8E918F'}
      bg={light ? '#FFFFFF' : '#131314'}
      onPress={busy ? undefined : onPress}
      pressStyle={{ opacity: 0.85 }}
    >
      {busy ? (
        <Spinner color={ink} />
      ) : (
        <Image source={LOGO} style={{ width: 20, height: 20 }} />
      )}
      <Text color={ink} fontSize={17} fontWeight="600" text="center">
        {label}
      </Text>
    </XStack>
  );
}
