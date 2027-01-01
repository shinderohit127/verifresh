import type { Report } from '@verifresh/shared';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Text } from 'react-native';
import { InspectionDetails } from '@/components/InspectionDetails';
import { Body, Button, Card, Heading, LoadError, Loading, Notice, Screen, styles } from '@/components/ui';
import { api } from '@/lib/client';

function CheckResult({ check }: { check: Report['check'] }) {
  if (!check.photoIntact) {
    return <Notice tone="bad" title="The photo has been changed">It no longer matches the photo that was graded. Do not rely on this report.</Notice>;
  }
  if (!check.recordsIntact) {
    return <Notice tone="bad" title="This record has been changed">The stored records no longer match their fingerprints. Do not rely on this report.</Notice>;
  }
  if (check.fingerprintMatches === false) {
    return <Notice tone="bad" title="This does not match your link">The record is different from the one this link was made for, or the link was edited. Do not rely on this report.</Notice>;
  }
  if (check.fingerprintMatches === null) {
    return <Notice tone="warn" title="No sign of changes, but the link is incomplete">The end of the link is missing, so we can&apos;t compare this record with the original. Ask the sender for the full link.</Notice>;
  }
  return <Notice tone="good" title="Unchanged since it was sent">The photo, grade and decision match the fingerprint in your link.</Notice>;
}

export default function ReportScreen() {
  const { id, f } = useLocalSearchParams<{ id: string; f?: string }>();
  const { data, isPending, error, refetch } = useQuery({ queryKey: ['report', id, f], queryFn: () => api.report(id, f), staleTime: 0 });
  return (
    <Screen>
      {isPending && <Loading label="Checking the report" />}
      {error && <LoadError error={error} retry={() => void refetch()} />}
      {data && (
        <>
          <CheckResult check={data.check} />
          <InspectionDetails inspection={data.inspection} />
          <Card>
            <Heading>How the check works</Heading>
            <Body>
              Each record is fingerprinted together with the one before it, and your link holds a copy of the final fingerprint. Changing the photo, grade, dates or decision would break the match.
            </Body>
            <Body muted>It shows the record has not changed since it was saved. It does not prove where the photo was taken or that the receiver was right.</Body>
            <Text selectable style={styles.small}>{`Fingerprint: ${data.inspection.fingerprint}`}</Text>
          </Card>
          <Button tone="plain" label="About VeriFresh" onPress={() => router.push('/')} />
        </>
      )}
    </Screen>
  );
}
