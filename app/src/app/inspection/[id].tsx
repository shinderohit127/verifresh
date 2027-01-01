import type { DecisionInput, Inspection } from '@verifresh/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';
import { InspectionDetails } from '@/components/InspectionDetails';
import { Body, Button, Card, Field, Heading, LoadError, Loading, Notice, Screen } from '@/components/ui';
import { api, reportPath, reportUrl } from '@/lib/client';

function Decide({ inspection }: { inspection: Inspection }) {
  const queryClient = useQueryClient();
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const decide = useMutation({
    mutationFn: (input: DecisionInput) => api.decide(inspection.id, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(['inspection', updated.id], updated);
      void queryClient.invalidateQueries({ queryKey: ['inspections'] });
    },
  });
  const error = decide.isError && <Notice tone="bad" title="Your decision was not saved">{decide.error.message}</Notice>;

  if (rejecting) {
    return (
      <Card>
        <Heading>Why are you rejecting it?</Heading>
        <Field label="Reason" hint="Your supplier will see this." value={note} onChangeText={setNote} multiline maxLength={500} autoFocus />
        {error}
        <Button
          tone="danger"
          label="Reject delivery"
          busy={decide.isPending}
          disabled={note.trim() === ''}
          onPress={() => decide.mutate({ decision: 'rejected', note })}
        />
        <Button tone="plain" label="Back" onPress={() => setRejecting(false)} />
      </Card>
    );
  }
  return (
    <Card>
      <Heading>Your decision</Heading>
      <Body muted>The grade is advice. Look at the produce yourself before you decide, because a decision can&apos;t be changed.</Body>
      {error}
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Accept delivery" busy={decide.isPending} onPress={() => decide.mutate({ decision: 'accepted' })} />
        </View>
        <View style={styles.action}>
          <Button tone="danger" label="Reject" disabled={decide.isPending} onPress={() => setRejecting(true)} />
        </View>
      </View>
    </Card>
  );
}

function ShareReport({ inspection }: { inspection: Inspection }) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const url = reportUrl(inspection);
  async function share() {
    try {
      if (Platform.OS === 'web') {
        await navigator.clipboard.writeText(url);
        setState('copied');
      } else {
        await Share.share({ message: url });
      }
    } catch {
      setState('failed');
    }
  }
  return (
    <Card>
      <Heading>Send the report</Heading>
      <Body muted>The link carries a fingerprint of this record. If anyone changes the record later, including us, the report will say so.</Body>
      <Button label={Platform.OS !== 'web' ? 'Share report' : state === 'copied' ? 'Link copied' : 'Copy report link'} onPress={() => void share()} />
      <Button tone="plain" label="Open report" onPress={() => router.push(reportPath(inspection))} />
      {state === 'failed' && <Notice tone="warn" title="Copy the link yourself">{url}</Notice>}
    </Card>
  );
}

export default function InspectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isPending, error, refetch } = useQuery({ queryKey: ['inspection', id], queryFn: () => api.inspection(id) });
  return (
    <Screen>
      {isPending && <Loading label="Loading the inspection" />}
      {error && <LoadError error={error} retry={() => void refetch()} />}
      {data && (
        <>
          <InspectionDetails inspection={data} />
          {data.decision ? <ShareReport inspection={data} /> : <Decide inspection={data} />}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { flexGrow: 1, flexBasis: 160 },
});
