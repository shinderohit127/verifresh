import { PRODUCE, type Produce } from '@verifresh/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card, color, Field, Notice, Screen, styles as ui } from '@/components/ui';
import { api } from '@/lib/client';

const OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 };

export default function NewInspection() {
  const queryClient = useQueryClient();
  const [photo, setPhoto] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [produce, setProduce] = useState<Produce | null>(null);
  const [supplier, setSupplier] = useState('');
  const [lot, setLot] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  const submit = useMutation({
    mutationFn: api.submit,
    onSuccess: (inspection) => {
      queryClient.setQueryData(['inspection', inspection.id], inspection);
      void queryClient.invalidateQueries({ queryKey: ['inspections'] });
      router.replace(`/inspection/${inspection.id}`);
    },
  });

  async function takePhoto() {
    setProblem(null);
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setProblem('VeriFresh needs camera access to take a photo. Allow it in Settings, or choose an existing photo.');
      return;
    }
    const picked = await ImagePicker.launchCameraAsync(OPTIONS);
    if (!picked.canceled) setPhoto(picked.assets[0] ?? null);
  }

  async function choosePhoto() {
    setProblem(null);
    const picked = await ImagePicker.launchImageLibraryAsync(OPTIONS);
    if (!picked.canceled) setPhoto(picked.assets[0] ?? null);
  }

  function send() {
    if (!photo) return setProblem('Add a photo of the produce.');
    if (!produce) return setProblem('Choose the type of produce.');
    if (!supplier.trim()) return setProblem('Enter the supplier name.');
    setProblem(null);
    submit.mutate({ photo, produce, supplier, lot });
  }

  const message = problem ?? submit.error?.message;
  return (
    <Screen>
      <Card>
        <Text style={ui.fieldLabel}>Photo</Text>
        {photo && <Image source={{ uri: photo.uri }} accessibilityLabel="The photo you chose" resizeMode="contain" style={styles.photo} />}
        <View style={styles.photoButtons}>
          {/* A phone's browser offers the camera from the same picker, so web needs only one button. */}
          {Platform.OS !== 'web' && <View style={styles.grow}><Button label="Take photo" onPress={() => void takePhoto()} /></View>}
          <View style={styles.grow}>
            <Button tone="plain" label={photo ? 'Change photo' : 'Choose photo'} onPress={() => void choosePhoto()} />
          </View>
        </View>
        <Text style={ui.small}>Fill the frame with one type of produce, in good light, with any damage facing the camera.</Text>
      </Card>
      <Card>
        <View style={ui.field}>
          <Text style={ui.fieldLabel}>Produce</Text>
          <View role="radiogroup" aria-label="Produce" style={styles.chips}>
            {PRODUCE.map((item) => {
              const selected = item === produce;
              return (
                <Pressable
                  key={item}
                  role="radio"
                  aria-checked={selected}
                  onPress={() => setProduce(item)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <Text style={[styles.chipText, selected && { color: color.label }]}>{item}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field label="Supplier" value={supplier} onChangeText={setSupplier} maxLength={80} autoCapitalize="words" />
        <Field label="Lot or invoice number (optional)" value={lot} onChangeText={setLot} maxLength={60} autoCapitalize="characters" />
      </Card>
      {message && <Notice tone="bad" title="Not sent yet">{message}</Notice>}
      <Button label={submit.isPending ? 'Grading the photo' : 'Grade this photo'} busy={submit.isPending} onPress={send} />
      <Text style={ui.small}>
        The photo goes to Google&apos;s Gemini for grading. The supplier name does not. Anyone with a report&apos;s link can see its photo and details, so keep people and paperwork out of the frame.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 2, backgroundColor: color.floor },
  photoButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  grow: { flexGrow: 1, flexBasis: 160 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, justifyContent: 'center', borderWidth: 1, borderColor: color.muted, borderRadius: 22, paddingHorizontal: 16 },
  chipSelected: { backgroundColor: color.leaf, borderColor: color.leaf },
  chipText: { fontSize: 15, color: color.ink, textTransform: 'capitalize' },
});
