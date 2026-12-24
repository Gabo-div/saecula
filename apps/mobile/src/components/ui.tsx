import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode, Ref } from 'react';
import { TextInput, type TextInputProps } from 'react-native';
import { Spinner, styled, Text as TamaguiText, View, XStack, YStack } from 'tamagui';

import { capitalize } from '@/lib/text';
import { useAppTheme } from '@/store/themeStore';
import { EMBER, FONT, type ThemeColor } from '@/theme/colors';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export const Text = styled(TamaguiText, { fontFamily: '$body', fontWeight: '500' });

export function IconButton({
  icon,
  onPress,
  testID,
  tone = 'card',
  color,
}: {
  icon: IconName;
  onPress?: () => void;
  testID?: string;
  tone?: 'card' | 'raised' | 'glass' | 'plain';
  color?: ThemeColor;
}) {
  const c = useAppTheme();
  const bg = { card: c.bgElevated, raised: c.raised, glass: c.glass, plain: 'transparent' }[tone];
  return (
    <View
      testID={testID}
      role="button"
      width={44}
      height={44}
      rounded={22}
      bg={bg}
      items="center"
      justify="center"
      onPress={onPress}
      pressStyle={{ opacity: 0.7 }}
    >
      <MaterialCommunityIcons name={icon} size={22} color={color ?? (tone === 'glass' ? c.onGlass : c.text)} />
    </View>
  );
}

export function PillButton({
  label,
  onPress,
  icon,
  soft = false,
  busy = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  soft?: boolean;
  busy?: boolean;
  testID?: string;
}) {
  const c = useAppTheme();
  const ink = soft ? c.text : c.onFill;
  return (
    <XStack
      testID={testID}
      role="button"
      minH={52}
      px="$5"
      py="$2"
      rounded={26}
      items="center"
      justify="center"
      gap={10}
      bg={soft ? c.raised : c.fill}
      onPress={busy ? undefined : onPress}
      pressStyle={{ opacity: 0.85 }}
    >
      {busy ? (
        <Spinner color={ink} />
      ) : icon ? (
        <MaterialCommunityIcons name={icon} size={20} color={ink} />
      ) : null}
      <Text color={ink} fontSize={17} fontWeight="700" text="center">
        {label}
      </Text>
    </XStack>
  );
}

export function TextLink({
  label,
  onPress,
  quiet = false,
  testID,
}: {
  label: string;
  onPress: () => void;
  quiet?: boolean;
  testID?: string;
}) {
  const c = useAppTheme();
  return (
    <View testID={testID} role="button" minH={44} items="center" justify="center" onPress={onPress} pressStyle={{ opacity: 0.7 }}>
      <Text color={quiet ? c.muted : c.accent} fontSize={16} fontWeight="600" text="center">
        {label}
      </Text>
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const c = useAppTheme();
  const ink = selected ? c.bg : c.text;
  return (
    <XStack
      role="button"
      aria-selected={selected}
      height={44}
      px={17}
      rounded={22}
      items="center"
      justify="center"
      gap={7}
      bg={selected ? c.text : c.bgElevated}
      onPress={onPress}
      pressStyle={{ opacity: 0.7 }}
    >
      {icon && <MaterialCommunityIcons name={icon} size={17} color={ink} />}
      <Text color={ink} fontSize={15} fontWeight="600">
        {label}
      </Text>
    </XStack>
  );
}

export function Segmented<T extends string | boolean>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const c = useAppTheme();
  return (
    <XStack p={4} rounded={26} bg={c.bgElevated}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <View
            key={String(o.value)}
            role="button"
            aria-selected={active}
            flex={1}
            height={44}
            rounded={22}
            items="center"
            justify="center"
            bg={active ? c.segment : 'transparent'}
            onPress={() => onChange(o.value)}
            pressStyle={{ opacity: 0.7 }}
          >
            <Text color={active ? c.onSegment : c.muted} fontSize={15} fontWeight="600" numberOfLines={1}>
              {o.label}
            </Text>
          </View>
        );
      })}
    </XStack>
  );
}

export function SectionLabel({ children }: { children: string }) {
  const c = useAppTheme();
  return (
    <Text color={c.muted} fontSize={14} fontWeight="600">
      {children}
    </Text>
  );
}

export function Card(props: ComponentProps<typeof YStack>) {
  const c = useAppTheme();
  return <YStack rounded={22} bg={c.bgElevated} overflow="hidden" {...props} />;
}

// Lets scrolling text melt into the page at the bottom of its box.
export function BottomFade({ height }: { height: number }) {
  const c = useAppTheme();
  return (
    <LinearGradient
      colors={[`${c.bg}00`, c.bg]}
      locations={[0, 0.9]}
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}
      pointerEvents="none"
    />
  );
}

// One line of a list card. Rows after the first draw the line that parts them.
export function ListRow({
  title,
  subtitle,
  icon,
  left,
  right,
  first = false,
  active = false,
  danger = false,
  onPress,
  testID,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  left?: ReactNode;
  right?: ReactNode;
  first?: boolean;
  active?: boolean;
  danger?: boolean;
  onPress?: () => void;
  testID?: string;
}) {
  const c = useAppTheme();
  const ink = danger ? c.error : active ? c.accent : c.text;
  return (
    <XStack
      testID={testID}
      role={onPress ? 'button' : undefined}
      items="center"
      gap={14}
      minH={56}
      px={18}
      py={10}
      borderTopWidth={first ? 0 : 1}
      borderTopColor={c.border}
      onPress={onPress}
      pressStyle={onPress ? { opacity: 0.7 } : undefined}
    >
      {left ?? (icon && <MaterialCommunityIcons name={icon} size={22} color={danger ? c.error : c.accent} />)}
      <YStack flex={1} gap={2}>
        <Text color={ink} fontSize={17} fontWeight={active ? '700' : '600'}>
          {title}
        </Text>
        {!!subtitle && (
          <Text color={c.muted} fontSize={14}>
            {subtitle}
          </Text>
        )}
      </YStack>
      {right}
    </XStack>
  );
}

export function Chevron({ down = false }: { down?: boolean }) {
  const c = useAppTheme();
  return <MaterialCommunityIcons name={down ? 'chevron-down' : 'chevron-right'} size={22} color={c.muted} />;
}

export function Check() {
  const c = useAppTheme();
  return <MaterialCommunityIcons name="check" size={20} color={c.accent} />;
}

export function Field({ label, style, ...input }: { label: string } & TextInputProps) {
  const c = useAppTheme();
  return (
    <YStack gap={7}>
      <Text color={c.muted} fontSize={14} fontWeight="600">
        {label}
      </Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        selectionColor={c.accent}
        {...input}
        style={[
          {
            height: 54,
            paddingHorizontal: 18,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.bgElevated,
            color: c.text,
            // Figtree spreads the password dots so wide that long ones do not fit.
            fontFamily: input.secureTextEntry ? undefined : FONT.body,
            fontSize: 17,
          },
          style,
        ]}
      />
    </YStack>
  );
}

export function SearchBox({ right, ...input }: { right?: ReactNode; ref?: Ref<TextInput> } & TextInputProps) {
  const c = useAppTheme();
  return (
    <XStack items="center" gap={10} height={48} px={16} rounded={24} bg={c.bgElevated}>
      <MaterialCommunityIcons name="magnify" size={22} color={c.muted} />
      <TextInput
        placeholderTextColor={c.muted}
        selectionColor={c.accent}
        returnKeyType="search"
        {...input}
        style={{ flex: 1, color: c.text, fontFamily: FONT.body, fontSize: 16, paddingVertical: 0 }}
      />
      {right}
    </XStack>
  );
}

// Previous / label / next, for days and months.
export function Stepper({
  label,
  onPrev,
  onNext,
  onLabel,
  testID,
}: {
  label: string;
  onPrev: () => void;
  onNext: () => void;
  onLabel?: () => void; // makes the label a button that opens a date picker
  testID?: { prev: string; next: string; label?: string };
}) {
  const c = useAppTheme();
  return (
    <XStack items="center" gap="$2">
      <IconButton icon="chevron-left" testID={testID?.prev} onPress={onPrev} />
      <XStack
        testID={testID?.label}
        role={onLabel ? 'button' : undefined}
        flex={1}
        height={44}
        rounded={22}
        items="center"
        justify="center"
        gap={8}
        px={12}
        bg={onLabel ? c.bgElevated : 'transparent'}
        onPress={onLabel}
        pressStyle={onLabel ? { opacity: 0.7 } : undefined}
      >
        <Text
          color={c.text}
          fontSize={onLabel ? 15 : 17}
          fontWeight="700"
          shrink={1}
          numberOfLines={1}
        >
          {capitalize(label)}
        </Text>
        {onLabel && <MaterialCommunityIcons name="calendar-month-outline" size={18} color={c.accent} />}
      </XStack>
      <IconButton icon="chevron-right" testID={testID?.next} onPress={onNext} />
    </XStack>
  );
}

// The accent choices of the app and of the share card. Gold is the phoenix's own, so
// it shows its two colours.
export function AccentSwatches({
  colors,
  value,
  onChange,
}: {
  colors: { key: string; color: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <XStack justify="space-between">
      {colors.map(({ key, color }) => (
        <View
          key={key}
          testID={`accent-${key}`}
          role="button"
          aria-selected={key === value}
          width={44}
          height={44}
          rounded={22}
          overflow="hidden"
          items="center"
          justify="center"
          style={{ backgroundColor: color }}
          onPress={() => onChange(key)}
          pressStyle={{ opacity: 0.8 }}
        >
          {key === 'gold' && <View position="absolute" t={0} b={0} l={0} width={22} bg={EMBER} />}
          {key === value && (
            <View width={26} height={26} rounded={13} bg={'#ffffff' as never} items="center" justify="center">
              <MaterialCommunityIcons name="check" size={18} color="#14162b" />
            </View>
          )}
        </View>
      ))}
    </XStack>
  );
}
