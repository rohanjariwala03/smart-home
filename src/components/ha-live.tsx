import type { HassEntity } from 'home-assistant-js-websocket';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Modal } from '@/components/modal';
import { DEMO_LIVE } from '@/demo';
import { name, unavailable, useHA } from '@/ha';

// CameraEntityFeature.STREAM
const STREAM = 2;

/** Any Home Assistant camera that isn't Local Camera Vision's (Frigate, UniFi, Reolink, ONVIF, generic RTSP…). */
export const isHaCamera = (e: HassEntity) => e.entity_id.startsWith('camera.') && !e.attributes.snapshot_of;

/**
 * Live view through Home Assistant itself: its HLS stream (the camera must support streaming and HA's `stream`
 * integration must be on), played by iOS's own player. A camera without a stream shows its picture, refreshed every
 * two seconds.
 */
export function HaLiveView({ camera, onClose }: { camera: HassEntity; onClose: () => void }) {
  useKeepAwake();
  const { conn, creds, devices: registry } = useHA();
  const insets = useSafeAreaInsets();
  // Home Assistant's own Blink cameras have no stream: their picture is the last clip's, live view is in the Blink app.
  const blink = registry[camera.entity_id]?.manufacturer === 'Blink';
  const canStream = !blink && ((camera.attributes.supported_features ?? 0) & STREAM) > 0;
  const picture: string | undefined = camera.attributes.entity_picture;
  const [url, setUrl] = useState<string>();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [tick, setTick] = useState(0);
  const error =
    !conn || !creds ? DEMO_LIVE // only the demo house has no connection here
    : unavailable(camera) ? 'Home Assistant can’t reach this camera right now.'
    : !canStream && !picture ? 'This camera has no picture or live stream in Home Assistant.'
    : failed;

  useEffect(() => {
    if (!conn || !creds || !canStream) return;
    conn
      .sendMessagePromise<{ url: string }>({ type: 'camera/stream', entity_id: camera.entity_id, format: 'hls' })
      .then(
        (r) => setUrl(creds.url + r.url),
        (e) => setFailed(e?.message ? `No live stream: ${e.message}` : 'This camera has no live stream.'),
      );
  }, [conn, creds, camera.entity_id, canStream]);

  // Without a stream, the picture refreshes instead.
  const still = !canStream && !!creds && !error;
  useEffect(() => {
    if (!still) return;
    const t = setInterval(() => setTick((n) => n + 1), 2000);
    return () => clearInterval(t);
  }, [still]);

  const player = useVideoPlayer(url ?? null, (p) => {
    p.muted = true;
    p.play();
  });
  // Home Assistant can hand out a stream that then won't play (camera unreachable, a codec iOS can't play).
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status, error: e }) => {
      setPlaying(status === 'readyToPlay');
      if (status === 'error') setFailed(`The live stream didn’t play${e?.message ? `: ${e.message}` : '.'}`);
    });
    return () => sub.remove();
  }, [player]);

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" supportedOrientations={['portrait', 'landscape']} onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>
            {name(camera)}
          </Text>
          {url && playing && !failed && <Text style={styles.live}>LIVE</Text>}
          <Pressable accessibilityRole="button" hitSlop={12} onPress={onClose}>
            <Text style={styles.done}>Done</Text>
          </Pressable>
        </View>
        <View style={styles.flex}>
          {url && !failed ? (
            <VideoView player={player} style={styles.flex} contentFit="contain" nativeControls allowsPictureInPicture />
          ) : error ? (
            <View style={styles.center}>
              {creds && picture && <Image style={styles.picture} resizeMode="contain" source={{ uri: `${creds.url}${picture}` }} />}
              <Text style={styles.note}>{error}</Text>
            </View>
          ) : creds && picture && !canStream ? (
            <View style={styles.flex}>
              <Image style={styles.flex} resizeMode="contain" source={{ uri: `${creds.url}${picture}&t=${tick}` }} />
              {blink && <Text style={styles.note}>The latest picture. Live view is in the Blink app.</Text>}
            </View>
          ) : (
            <View style={styles.center}>
              <ActivityIndicator color="#fff" />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  title: { flex: 1, color: '#fff', fontSize: 17, fontWeight: '700' },
  live: { color: '#fff', fontSize: 11, fontWeight: '800', backgroundColor: '#FF3B30', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' },
  done: { color: '#0A84FF', fontSize: 17, fontWeight: '600' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24 },
  picture: { width: '100%', aspectRatio: 16 / 9 },
  note: { color: 'rgba(255,255,255,0.8)', fontSize: 15, textAlign: 'center' },
});
