import React, { useState } from 'react';
import { ActivityIndicator, Image, View, Text, StyleSheet } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { RiderPage, RiderScroll, RiderPill } from '../../components/RiderUI';
import { riderTheme as C } from '../../theme/riderTheme';

export default function RiderDocumentPreviewScreen({ navigation, route }) {
  const { document } = route.params || {};
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageUnavailable, setImageUnavailable] = useState(false);
  const fileUrl = document?.fileUrl
    ? document.fileUrl.startsWith('http')
      ? document.fileUrl
      : `https://food-delivery-platform-ypx6.onrender.com/${document.fileUrl.replace(/^\/+/, '')}`
    : null;
  const tone = document?.status === 'approved' ? 'success' : document?.status === 'rejected' ? 'danger' : 'warning';
  return (
    <RiderPage navigation={navigation} title="Document Preview" subtitle={document?.type || 'Rider document'}>
      <RiderScroll>
        <View style={styles.preview}>
          {fileUrl && !imageUnavailable ? (
            <Image
              source={{ uri: fileUrl }}
              style={styles.image}
              resizeMode="contain"
              onLoad={() => setImageLoaded(true)}
              onError={() => setImageUnavailable(true)}
            />
          ) : fileUrl ? (
            <View style={styles.placeholder}>
              <Ionicons name="document-text-outline" size={36} color={C.muted} />
              <Text style={styles.placeholderText}>Document preview unavailable</Text>
            </View>
          ) : (
            <View style={styles.placeholder}>
              <Ionicons name="document-text-outline" size={36} color={C.muted} />
              <Text style={styles.placeholderText}>Document preview unavailable</Text>
            </View>
          )}
          {fileUrl && !imageLoaded && !imageUnavailable && (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color={C.primary} />
              <Text style={styles.placeholderText}>Loading document preview…</Text>
            </View>
          )}
        </View>
        <View style={styles.details}>
          <Text style={styles.name}>{document?.name || document?.type || 'Document'}</Text>
          <RiderPill tone={tone} label={document?.status || 'Pending'} />
        </View>
      </RiderScroll>
    </RiderPage>
  );
}

const styles = StyleSheet.create({
  preview: { height: 420, borderRadius: 22, borderWidth: 1, borderColor: C.border, backgroundColor: C.canvas, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  loadingOverlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: C.canvas },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  placeholderText: { color: C.muted, fontWeight: '800' },
  details: { marginTop: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  name: { color: C.title, fontSize: 16, fontWeight: '900' },
});
