import { ACCURACY, type Inspection, type Sample } from '@verifresh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Body, Button, Card, color, font, GradeSticker, Heading, LoadError, Loading, Notice, PhotoCredit, Screen, styles as ui, when } from '@/components/ui';
import { api, photoUrl, samplePhotoUrl } from '@/lib/client';

const STATUS = { accepted: 'Accepted', rejected: 'Rejected' };

function Samples({ samples }: { samples: Sample[] }) {
  const queryClient = useQueryClient();
  const start = useMutation({
    mutationFn: ({ id, supplier, lot, produce }: Sample) => api.submit({ sampleId: id, supplier, lot, produce }),
    onSuccess: (inspection) => {
      queryClient.setQueryData(['inspection', inspection.id], inspection);
      void queryClient.invalidateQueries({ queryKey: ['inspections'] });
      router.push(`/inspection/${inspection.id}`);
    },
  });
  return (
    <Card>
      <Heading>Try a sample delivery</Heading>
      <Body muted>Pick a photo to grade it, then accept or reject the delivery.</Body>
      <View style={styles.samples}>
        {samples.map((sample) => (
          <Pressable
            key={sample.id}
            role="button"
            aria-label={`Grade the sample: ${sample.title}`}
            disabled={start.isPending}
            onPress={() => start.mutate(sample)}
            style={({ pressed }) => [styles.sample, (pressed || start.isPending) && { opacity: 0.6 }]}
          >
            <Image source={{ uri: samplePhotoUrl(sample.id) }} style={styles.samplePhoto} />
            <Text style={ui.fieldLabel}>{sample.title}</Text>
          </Pressable>
        ))}
      </View>
      {start.isPending && <Loading label="Grading the photo" />}
      {start.isError && <Notice tone="bad" title="That sample was not graded">{start.error.message}</Notice>}
      {[...new Map(samples.map(({ credit }) => [credit.source, credit])).values()].map((credit) => (
        <PhotoCredit key={credit.source} label="Sample photos" credit={credit} />
      ))}
    </Card>
  );
}

function InspectionRow({ inspection }: { inspection: Inspection }) {
  const { supplier, produce, result } = inspection.graded;
  const status = inspection.decision ? STATUS[inspection.decision.decision] : 'Needs a decision';
  return (
    <Link href={`/inspection/${inspection.id}`} asChild>
      <Pressable style={styles.row}>
        <Image source={{ uri: photoUrl(inspection.id) }} style={styles.thumbnail} />
        <View style={styles.rowText}>
          <Text style={styles.rowTitle}>{`${supplier}, ${produce}`}</Text>
          <Text style={ui.small}>{`${status} · ${when(inspection.gradedAt)}`}</Text>
        </View>
        <GradeSticker grade={result.grade} small />
      </Pressable>
    </Link>
  );
}

function Accuracy() {
  const { matched, photos, range95, poorPhotos, poorGradedGood, poorGradedFair, testedOn, model } = ACCURACY;
  return (
    <Card>
      <Heading>How often is the grade right?</Heading>
      <Body>
        {`In a test on ${photos} labeled photos, the AI grade matched the label ${Math.round((100 * matched) / photos)}% of the time. Of the ${poorPhotos} rotten items, it graded ${poorGradedGood} as good and ${poorGradedFair} as fair.`}
      </Body>
      <Body>Treat it as a second opinion. You make the decision.</Body>
      <Text style={ui.small}>
        {`${matched} of ${photos} matched (95% range ${range95[0]}-${range95[1]}%). Tested ${testedOn} with ${model} on AgriFreshNET photos that were not used to tune it. They show single items, not real deliveries, and some labels seem to follow age more than looks.`}
      </Text>
    </Card>
  );
}

export default function Home() {
  const samples = useQuery({ queryKey: ['samples'], queryFn: api.samples });
  const inspections = useQuery({ queryKey: ['inspections'], queryFn: api.inspections });
  return (
    <Screen>
      <View style={styles.intro}>
        <Text role="heading" aria-level={1} style={styles.title}>Bad delivery? Get it on record before the truck leaves.</Text>
        <Body>Photograph the produce, get a condition grade, and send your supplier a report they can check for changes.</Body>
      </View>
      <Button label="Inspect a delivery" onPress={() => router.push('/new')} />
      {samples.data && samples.data.length > 0 && <Samples samples={samples.data} />}
      <Card>
        <Heading>Your inspections</Heading>
        {inspections.isPending && <Loading label="Loading your inspections" />}
        {inspections.isError && <LoadError error={inspections.error} retry={() => void inspections.refetch()} />}
        {inspections.data?.length === 0 && <Body muted>Nothing yet. Inspections you make on this device appear here.</Body>}
        {inspections.data?.map((inspection) => <InspectionRow key={inspection.id} inspection={inspection} />)}
      </Card>
      <Accuracy />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: 10, paddingVertical: 12 },
  title: { fontFamily: font.strong, fontSize: 40, lineHeight: 42, color: color.ink },
  samples: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  sample: { flexGrow: 1, flexBasis: 140, gap: 6 },
  samplePhoto: { width: '100%', aspectRatio: 1, borderRadius: 2, backgroundColor: color.floor },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderColor: color.line, paddingTop: 12 },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 16, lineHeight: 22, fontWeight: '600', color: color.ink },
  thumbnail: { width: 52, height: 52, borderRadius: 2, backgroundColor: color.floor },
});
