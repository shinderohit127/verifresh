import type { Credit, Grade } from '@verifresh/shared';
import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export const color = {
  floor: '#E9EEEA',
  label: '#FFFFFF',
  ink: '#15241B',
  muted: '#55645B',
  line: '#C5D0C8',
  leaf: '#0B5D3B',
  amber: '#8A5200',
  tomato: '#B3261E',
  slate: '#4A5560',
};

export const font = { heading: 'BarlowCondensed_600SemiBold', strong: 'BarlowCondensed_700Bold' };

export function PhotoCredit({ credit, label }: { credit: Credit; label: string }) {
  return (
    <Text style={styles.small}>
      {`${label}: `}
      <Link href={credit.source as `https://${string}`} target="_blank" style={styles.link}>{credit.text}</Link>
      {', '}
      <Link href={credit.licenseUrl as `https://${string}`} target="_blank" style={styles.link}>{credit.license}</Link>
      {'. Resized.'}
    </Text>
  );
}

const GRADE: Record<Grade, { word: string; tint: string }> = {
  good: { word: 'Good', tint: color.leaf },
  fair: { word: 'Fair', tint: color.amber },
  poor: { word: 'Poor', tint: color.tomato },
  cannot_grade: { word: 'No grade', tint: color.slate },
};

/** Shaped like the sticker on a piece of fruit: the one decorative element in the app. */
export function GradeSticker({ grade, small = false }: { grade: Grade; small?: boolean }) {
  const { word, tint } = GRADE[grade];
  return (
    <View
      accessible
      accessibilityLabel={`Visible condition: ${word}`}
      style={[styles.sticker, small && styles.stickerSmall, { backgroundColor: tint }]}
    >
      <View style={[styles.stickerRing, small && styles.stickerRingSmall]}>
        <Text style={[styles.stickerWord, small && styles.stickerWordSmall]}>{word}</Text>
      </View>
    </View>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[styles.screen, { paddingBottom: bottom + 40 }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets // iOS: keeps the focused field above the keyboard
    >
      {children}
    </ScrollView>
  );
}

export const Card = ({ children }: { children: ReactNode }) => <View style={styles.card}>{children}</View>;

export const Heading = ({ children }: { children: ReactNode }) => (
  <Text role="heading" aria-level={2} style={styles.heading}>{children}</Text>
);

export const Body = ({ children, muted = false }: { children: ReactNode; muted?: boolean }) => (
  <Text style={[styles.body, muted && { color: color.muted }]}>{children}</Text>
);

export function Button({ label, onPress, tone = 'primary', busy = false, disabled = false }: {
  label: string;
  onPress: () => void;
  tone?: 'primary' | 'danger' | 'plain';
  busy?: boolean;
  disabled?: boolean;
}) {
  const off = busy || disabled;
  const plain = tone === 'plain';
  return (
    <Pressable
      role="button"
      aria-busy={busy}
      aria-disabled={off}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        plain ? styles.buttonPlain : { backgroundColor: tone === 'danger' ? color.tomato : color.leaf },
        (pressed || off) && { opacity: 0.6 },
      ]}
    >
      {busy && <ActivityIndicator color={plain ? color.ink : color.label} />}
      <Text style={[styles.buttonText, plain && { color: color.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, hint, ...input }: { label: string; hint?: string } & TextInputProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...input}
        aria-label={label}
        placeholderTextColor={color.muted}
        style={[styles.input, input.multiline && styles.inputTall]}
      />
      {hint && <Text style={styles.small}>{hint}</Text>}
    </View>
  );
}

export function Notice({ tone, title, children }: { tone: 'good' | 'warn' | 'bad'; title: string; children?: ReactNode }) {
  const tint = { good: color.leaf, warn: color.amber, bad: color.tomato }[tone];
  return (
    <View role={tone === 'bad' ? 'alert' : undefined} style={[styles.notice, { borderColor: tint }]}>
      <Text style={[styles.noticeTitle, { color: tint }]}>{title}</Text>
      {children && <Text style={styles.body}>{children}</Text>}
    </View>
  );
}

export const Loading = ({ label }: { label: string }) => (
  <View aria-live="polite" style={styles.loading}>
    <ActivityIndicator color={color.leaf} />
    <Text style={styles.body}>{label}</Text>
  </View>
);

export function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <View style={styles.stack}>
      <Notice tone="bad" title="This did not load">{error.message}</Notice>
      <Button tone="plain" label="Try again" onPress={retry} />
    </View>
  );
}

export function when(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export const styles = StyleSheet.create({
  scroll: { flex: 1, backgroundColor: color.floor },
  screen: { width: '100%', maxWidth: 680, alignSelf: 'center', padding: 16, gap: 16 },
  stack: { gap: 12 },
  card: { backgroundColor: color.label, borderWidth: 1, borderColor: color.line, borderRadius: 4, padding: 16, gap: 12 },
  heading: { fontFamily: font.heading, fontSize: 24, lineHeight: 28, color: color.ink },
  body: { fontSize: 16, lineHeight: 23, color: color.ink },
  small: { fontSize: 14, lineHeight: 20, color: color.muted },
  link: { color: color.leaf, textDecorationLine: 'underline' },
  button: {
    minHeight: 50, borderRadius: 4, paddingHorizontal: 18, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  buttonPlain: { borderWidth: 1, borderColor: color.ink, backgroundColor: color.label },
  buttonText: { fontFamily: font.heading, fontSize: 20, color: color.label },
  field: { gap: 6 },
  fieldLabel: { fontSize: 15, fontWeight: '600', color: color.ink },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: color.muted, borderRadius: 4, paddingHorizontal: 12, paddingVertical: 10,
    fontSize: 16, color: color.ink, backgroundColor: color.label,
  },
  inputTall: { minHeight: 92, textAlignVertical: 'top' },
  notice: { borderWidth: 1, borderRadius: 4, padding: 14, gap: 4, backgroundColor: color.label },
  noticeTitle: { fontFamily: font.heading, fontSize: 20, lineHeight: 24 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16 },
  sticker: { width: 132, height: 92, borderRadius: 66, padding: 5, transform: [{ rotate: '-7deg' }] },
  stickerSmall: { width: 68, height: 40, borderRadius: 34, padding: 2 },
  stickerRing: { flex: 1, borderWidth: 1.5, borderColor: '#FFFFFFB0', borderRadius: 60, alignItems: 'center', justifyContent: 'center' },
  stickerRingSmall: { borderWidth: 1 },
  stickerWord: { fontFamily: font.strong, fontSize: 32, lineHeight: 36, color: color.label },
  stickerWordSmall: { fontSize: 15, lineHeight: 18 },
});
