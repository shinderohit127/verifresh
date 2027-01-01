import type { Defect, Inspection } from '@verifresh/shared';
import { Image, StyleSheet, Text, View } from 'react-native';
import { photoUrl } from '@/lib/client';
import { Body, Card, color, GradeSticker, Heading, Notice, PhotoCredit, styles as ui, when } from './ui';

const DEFECT: Record<Defect['type'], string> = {
  bruising: 'Bruising',
  mold: 'Mold',
  discoloration: 'Discoloration',
  shriveling: 'Shriveling',
  soft_or_sunken: 'Soft or sunken areas',
  cuts_or_cracks: 'Cuts or cracks',
  leaking_or_decay: 'Leaking or decay',
  other: 'Other visible defect',
};

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

/** The part shared by the receiver's screen and the public report. */
export function InspectionDetails({ inspection }: { inspection: Inspection }) {
  const { supplier, lot, produce, result, model } = inspection.graded;
  return (
    <>
      {model === 'fake' && (
        <Notice tone="warn" title="Test mode">No AI looked at this photo. The grade below is a placeholder.</Notice>
      )}
      <Card>
        {/* Evidence: show the whole photo, uncropped, with nothing on top of it. */}
        <Image
          source={{ uri: photoUrl(inspection.id) }}
          accessibilityLabel={`Photo of the ${produce} delivery from ${supplier}`}
          resizeMode="contain"
          style={styles.photo}
        />
        {inspection.photoCredit && <PhotoCredit label="Sample photo" credit={inspection.photoCredit} />}
        <View style={styles.verdict}>
          <View style={styles.verdictText}><Heading>What the photo shows</Heading></View>
          <GradeSticker grade={result.grade} />
        </View>
        <Body>{result.summary}</Body>
        {result.defects.map((defect, index) => (
          <Row key={index} label={DEFECT[defect.type]} value={defect.severity === 'major' ? 'Major' : 'Minor'} />
        ))}
        {!result.matchesDeclaredProduce && result.grade !== 'cannot_grade' && (
          <Notice tone="warn" title="Check the produce type">
            {`This was entered as ${produce}, but the photo looks like ${result.produceSeen}.`}
          </Notice>
        )}
        <Text style={ui.small}>
          An AI graded visible condition only. A photo can&apos;t show problems inside the produce or whether it is safe to eat.
        </Text>
      </Card>
      <Card>
        <Heading>Delivery</Heading>
        <Row label="Supplier" value={supplier} />
        <Row label="Produce" value={produce[0]!.toUpperCase() + produce.slice(1)} />
        {lot !== '' && <Row label="Lot or invoice" value={lot} />}
        <Row label="Graded" value={when(inspection.gradedAt)} />
      </Card>
      {inspection.decision && inspection.decidedAt && (
        <Card>
          <Heading>{inspection.decision.decision === 'accepted' ? 'Accepted by the receiver' : 'Rejected by the receiver'}</Heading>
          {inspection.decision.note !== '' && <Body>{inspection.decision.note}</Body>}
          <Row label="Decided" value={when(inspection.decidedAt)} />
          {inspection.decision.differsFromGrade && (
            <Text style={ui.small}>The receiver&apos;s decision differs from the AI grade. The receiver&apos;s decision is the one that counts.</Text>
          )}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: 2, backgroundColor: color.floor },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 4 },
  verdictText: { flex: 1 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, borderTopWidth: 1, borderColor: color.line, paddingTop: 10 },
  rowLabel: { fontSize: 15, lineHeight: 21, color: color.muted },
  rowValue: { flexShrink: 1, fontSize: 15, lineHeight: 21, color: color.ink, fontWeight: '600', textAlign: 'right' },
});
