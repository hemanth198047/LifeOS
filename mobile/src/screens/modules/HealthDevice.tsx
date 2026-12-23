import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React, { useCallback, useEffect, useState } from 'react';
import { AppState, View } from 'react-native';
import { Button, List, Switch, Text } from '../../ui/paper';
import { Stat } from '../../components/ui';
import { useApp } from '../../app';
import { useAct, useOnline } from '../../online';
import { lockHeld, phoneHasLock, unlock, whileSystemDialog } from '../../platform/appLock';
import { openHealthConnectSettings, readHealthDays } from '../../platform/healthConnect';

const H = '/me/health';

/** Camera view that reports the first food barcode it sees. */
export function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const [perm, ask] = useCameraPermissions(); const [done, setDone] = useState(false);
  if (!perm) return null;
  if (!perm.granted) return (<Stat><Text>The camera is used only to read the barcode. No picture is saved or sent.</Text><Button mode="contained" onPress={() => whileSystemDialog(ask)}>Allow camera</Button><Button onPress={onClose}>Cancel</Button></Stat>);
  return (<View style={{ marginBottom: 12 }}>
    <CameraView style={{ height: 260, borderRadius: 16, overflow: 'hidden' }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e'] }}
      onBarcodeScanned={done ? undefined : ({ data }) => { if (/^\d{6,14}$/.test(data)) { setDone(true); onCode(data); } }} />
    <Button onPress={onClose}>Close camera</Button></View>);
}

/** Returns false while the Health screen should stay covered. */
export function useHealthLock() {
  const { store } = useApp(); const [open, setOpen] = useState<boolean | null>(null);
  const tryUnlock = useCallback(async () => { if (await whileSystemDialog(unlock)) setOpen(true); }, []);
  useEffect(() => {
    let on = false;
    store.kvGet('health_lock').then((v) => { on = v === '1'; setOpen(!on); if (on) void tryUnlock(); });
    const sub = AppState.addEventListener('change', (s) => { if (s === 'background' && !lockHeld()) store.kvGet('health_lock').then((v) => v === '1' && setOpen(false)); });
    return () => sub.remove();
  }, [store, tryUnlock]);
  return { open, tryUnlock };
}

export function PhoneFeatures() {
  const { store } = useApp(); const o = useOnline(); const { act, banner, setMsg } = useAct(); const [lock, setLock] = useState(false); const [busy, setBusy] = useState(false);
  useEffect(() => { store.kvGet('health_lock').then((v) => setLock(v === '1')); }, [store]);
  const toggle = async (on: boolean) => {
    if (on && !(await phoneHasLock())) return setMsg('Set up a screen lock on your phone first.');
    if (!(await whileSystemDialog(unlock))) return;
    await store.kvSet('health_lock', on ? '1' : '0'); setLock(on);
  };
  const copy = async () => {
    setBusy(true);
    try {
      const days = await whileSystemDialog(readHealthDays);
      if (!days.length) setMsg('Health Connect has nothing for the last 30 days.');
      else await act('POST', `${H}/x/import`, { days }, `Copied ${days.length} day(s) from Health Connect`);
    } catch (e: any) { setMsg(e?.message ?? 'Could not read Health Connect'); }
    setBusy(false);
  };
  const pdf = async () => {
    try {
      const text = (await o.session.text(`${H}/report`)).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      await whileSystemDialog(async () => {
        const { uri } = await Print.printToFileAsync({ html: `<html><body style="font-family:sans-serif;padding:24px"><pre style="white-space:pre-wrap;font:14px sans-serif">${text}</pre></body></html>` });
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: 'Health summary' });
      });
    } catch (e: any) { setMsg(e?.message ?? 'Could not make the PDF'); }
  };
  return (<Stat>{banner}<Text variant="titleSmall">This phone</Text>
    <List.Item title="Lock the Health screen" titleNumberOfLines={2} description="Uses your phone's fingerprint, face or PIN" right={() => <Switch value={lock} onValueChange={toggle} />} />
    <Button mode="contained" icon="heart-pulse" loading={busy} disabled={busy} onPress={copy}>Copy from Health Connect</Button>
    <Text variant="bodySmall">The last 30 days of steps, distance, sleep, weight and resting heart rate, sent to your Livoriyo server. Copied steps are added to any you type yourself.</Text>
    <Button onPress={openHealthConnectSettings}>Health Connect settings</Button>
    <Button icon="file-pdf-box" onPress={pdf}>Doctor summary as PDF</Button></Stat>);
}
