import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  StatusBar,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { getRiderDocuments, SERVER_ORIGIN } from '../../api/riderApi';
import { riderTheme } from '../../theme/riderTheme';

const COLORS = {
  primary: riderTheme.primary,
  background: riderTheme.background,
  white: riderTheme.surface,
  title: riderTheme.title,
  text: riderTheme.text,
  muted: riderTheme.muted,
  border: riderTheme.border,
  success: riderTheme.success,
  danger: riderTheme.danger,
};

const DOCUMENT_LABELS = {
  aadhaar_front: 'Aadhaar (Front)',
  aadhaar_back: 'Aadhaar (Back)',
  license: 'Driving License',
  vehicle_rc: 'Vehicle RC',
};
const UPLOADS_BASE_URL = SERVER_ORIGIN;

const getDocumentImageUrl = value => {
  if (!value) return null;
  if (/^[a-z][a-z\d+.-]*:/i.test(value)) return value;
  return `${UPLOADS_BASE_URL}/${value.replace(/^\/+/, '')}`;
};

export default function RiderDocumentsScreen({ navigation }) {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadedImages, setLoadedImages] = useState({});
  const [unavailableImages, setUnavailableImages] = useState({});

  useEffect(() => {
    fetchDocuments();
  }, []);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const res = await getRiderDocuments();
      setDocuments(res.data.documents || []);
    } catch (error) {
      Alert.alert('Error', 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = status => {
    if (status === 'approved' || status === 'verified') return COLORS.success;
    if (status === 'rejected') return COLORS.danger;
    return '#f59e0b'; // pending
  };
  const getStatusLabel = status =>
    status === 'verified' || status === 'approved'
      ? 'Verified'
      : status === 'rejected'
        ? 'Re-upload required'
        : 'Pending verification';

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <ScrollView style={styles.container}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={styles.backButton}
        >
          <Ionicons name="chevron-back" size={28} color={COLORS.title} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        <Text style={styles.pageTitle}>My Documents</Text>

        {documents.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons
              name="document-text-outline"
              size={64}
              color={COLORS.border}
            />
            <Text style={styles.emptyText}>No documents uploaded</Text>
          </View>
        ) : (
          documents.map(doc => {
            const imageUrl = getDocumentImageUrl(doc.fileUrl);
            return (
              <Pressable key={doc._id} style={styles.docCard} onPress={() => navigation.navigate('RiderDocumentPreview', { document: doc })}>
                <View style={styles.docHeader}>
                  <Text style={styles.docName}>
                    {DOCUMENT_LABELS[doc.type] || doc.type}
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: getStatusColor(doc.status) + '20' },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: getStatusColor(doc.status) },
                      ]}
                    >
                      {getStatusLabel(doc.status)}
                    </Text>
                  </View>
                </View>
                {doc.status === 'rejected' && doc.rejectionReason ? (
                  <View style={styles.rejectionReason}>
                    <Text style={styles.rejectionReasonTitle}>Rejection reason</Text>
                    <Text style={styles.rejectionReasonText}>
                      {doc.rejectionReason}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.docImageFrame}>
                  {imageUrl && !unavailableImages[doc._id] ? (
                    <>
                      <Image
                        source={{ uri: imageUrl }}
                        style={styles.docImage}
                        resizeMode="cover"
                        onLoad={() => setLoadedImages(previous => ({ ...previous, [doc._id]: true }))}
                        onError={() => setUnavailableImages(previous => ({ ...previous, [doc._id]: true }))}
                      />
                      {!loadedImages[doc._id] && (
                        <View style={styles.imagePlaceholder}>
                          <ActivityIndicator size="small" color={COLORS.primary} />
                          <Text style={styles.imagePlaceholderText}>Loading document preview…</Text>
                        </View>
                      )}
                    </>
                  ) : (
                    <View style={styles.imagePlaceholder}>
                      <Ionicons name="document-text-outline" size={30} color={COLORS.muted} />
                      <Text style={styles.imagePlaceholderText}>Document preview unavailable</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 12,
  },
  backText: { fontSize: 16, fontWeight: '700', color: COLORS.title },
  pageTitle: {
    fontSize: 28,
    fontWeight: '900',
    color: COLORS.title,
    letterSpacing: -0.5,
    marginBottom: 16,
  },
  docCard: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 3,
  },
  docHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  docName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'capitalize',
  },
  rejectionReason: {
    marginBottom: 8,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  rejectionReasonTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.danger,
  },
  rejectionReasonText: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.danger,
  },
  docImageFrame: { width: '100%', height: 150, borderRadius: 12, backgroundColor: '#f1f5f9', overflow: 'hidden' },
  docImage: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 12,
  },
  imagePlaceholder: { width: '100%', height: 150, borderRadius: 12, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center', gap: 6 },
  imagePlaceholderText: { color: COLORS.muted, fontSize: 12, fontWeight: '700' },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyText: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
  },
});
