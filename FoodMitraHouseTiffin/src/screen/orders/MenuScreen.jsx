// screens/partner/MenuScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  StatusBar,
  TextInput,
  Modal,
  Alert,
  RefreshControl,
  Switch,
  Image,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@react-native-vector-icons/ionicons';
import LinearGradient from 'react-native-linear-gradient';
import { COLORS } from '../../constants/colors';
import { tiffinHouseApi } from '../../api/tiffinHouseApi';

const CATEGORIES = [
  { id: 'All', label: 'All', icon: 'grid-outline' },
  { id: 'breakfast', label: 'Breakfast', icon: 'sunny-outline' },
  { id: 'lunch', label: 'Lunch', icon: 'sunny-outline' },
  { id: 'dinner', label: 'Dinner', icon: 'moon-outline' },
];

// ─── MENU CARD ────────────────────────────────────────────
const MenuCard = ({ item, onToggle, onEdit, onDelete, onPress }) => {
  const isAvailable = item.available;
  const handleToggle = () => onToggle(item.id);

  return (
    <Pressable style={styles.menuCardWrapper} onPress={onPress}>
      <View style={styles.menuCard}>
        {/* Colored strip */}
        <View
          style={[
            styles.colorStrip,
            { backgroundColor: isAvailable ? COLORS.success : '#ef4444' },
          ]}
        />

        {/* Main content */}
        <View style={styles.cardMain}>
          <View style={styles.cardRow}>
            <Image source={{ uri: item.image }} style={styles.dishImage} />
            <View style={styles.cardInfo}>
              <View style={styles.cardHeader}>
                <Text style={styles.dishName}>{item.name}</Text>
                <Text style={styles.dishPrice}>₹{item.price}</Text>
              </View>
              <Text style={styles.dishCategory}>
                {item.mealType} · {item.category}
              </Text>
              <View style={styles.cardFooter}>
                <View style={styles.toggleContainer}>
                  <Text style={styles.toggleLabel}>
                    {isAvailable ? 'Available' : 'Unavailable'}
                  </Text>
                  <Switch
                    trackColor={{ false: '#e5e7eb', true: COLORS.primary }}
                    thumbColor={isAvailable ? COLORS.white : '#f4f3f4'}
                    onValueChange={handleToggle}
                    value={isAvailable}
                  />
                </View>
                <View style={styles.actionButtons}>
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: '#dbeafe' }]}
                    onPress={() => onEdit(item)}
                  >
                    <Ionicons
                      name="pencil-outline"
                      size={16}
                      color={COLORS.primary}
                    />
                  </Pressable>
                  <Pressable
                    style={[styles.actionBtn, { backgroundColor: '#fecaca' }]}
                    onPress={() => onDelete(item.id)}
                  >
                    <Ionicons name="trash-outline" size={16} color="#ef4444" />
                  </Pressable>
                </View>
              </View>
            </View>
          </View>

        </View>
      </View>
    </Pressable>
  );
};

// ─── MAIN SCREEN ──────────────────────────────────────────
const MenuScreen = ({ navigation }) => {
  const [menu, setMenu] = useState([]);
  const [filteredMenu, setFilteredMenu] = useState([]);
  const [activeCategory, setActiveCategory] = useState('All');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    price: '',
    mealType: 'lunch',
    category: 'veg',
    image: '',
    description: '',
  });

  const loadMenu = async (showLoader = true) => {
    if (showLoader) setLoading(true);
    try {
      const response = await tiffinHouseApi.getTiffins();
      const items = (response.data?.data || []).map(item => ({
        ...item,
        id: item._id,
        available: Boolean(item.isAvailable),
        mealType: item.mealType || 'all',
      }));
      setMenu(items);
    } catch (error) {
      Alert.alert('Menu unavailable', error.message || 'Unable to load meals');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadMenu();
  }, []);

  // Filter menu
  useEffect(() => {
    if (activeCategory === 'All') {
      setFilteredMenu(menu);
    } else {
      setFilteredMenu(menu.filter(item => item.mealType === activeCategory));
    }
  }, [activeCategory, menu]);

  // ─── CRUD ────────────────────────────────────────────────
  const addItem = () => {
    if (
      !formData.name.trim() ||
      !formData.price ||
      !Number.isFinite(Number(formData.price)) ||
      Number(formData.price) <= 0
    ) {
      Alert.alert('Error', 'Please fill name and price');
      return;
    }
    saveItem();
  };

  const editItem = () => {
    if (
      !formData.name.trim() ||
      !formData.price ||
      !Number.isFinite(Number(formData.price)) ||
      Number(formData.price) <= 0
    ) {
      Alert.alert('Error', 'Please fill name and price');
      return;
    }
    saveItem();
  };

  const saveItem = async () => {
    setSaving(true);
    const payload = {
      name: formData.name.trim(),
      description: formData.description.trim(),
      price: Number(formData.price),
      image: formData.image.trim(),
      category: formData.category,
      mealType: formData.mealType,
    };
    try {
      if (editingItem) {
        await tiffinHouseApi.updateTiffin(editingItem.id, payload);
      } else {
        await tiffinHouseApi.createTiffin(payload);
      }
      await loadMenu(false);
      resetForm();
      setEditingItem(null);
      setModalVisible(false);
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Unable to save meal');
    } finally {
      setSaving(false);
    }
  };

  const deleteItem = id => {
    Alert.alert('Deactivate meal', 'Make this meal unavailable for ordering?', [
      { text: 'Keep active', style: 'cancel' },
      {
        text: 'Deactivate',
        style: 'destructive',
        onPress: async () => {
          try {
            await tiffinHouseApi.deleteTiffin(id);
            await loadMenu(false);
          } catch (error) {
            Alert.alert('Unable to deactivate', error.message);
          }
        },
      },
    ]);
  };

  const toggleAvailability = async id => {
    const original = menu.find(item => item.id === id);
    if (!original) return;
    setMenu(items =>
      items.map(item =>
        item.id === id ? { ...item, available: !item.available } : item,
      ),
    );
    try {
      await tiffinHouseApi.toggleTiffinAvailability(id);
      await loadMenu(false);
    } catch (error) {
      setMenu(items =>
        items.map(item =>
          item.id === id ? { ...item, available: original.available } : item,
        ),
      );
      Alert.alert('Availability update failed', error.message);
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      price: '',
      mealType: 'lunch',
      category: 'veg',
      image: '',
      description: '',
    });
  };

  const openAddModal = () => {
    resetForm();
    setEditingItem(null);
    setModalVisible(true);
  };

  const openEditModal = item => {
    setEditingItem(item);
    setFormData({
      name: item.name,
      price: String(item.price),
      mealType: item.mealType || 'all',
      category: item.category || 'veg',
      image: item.image || '',
      description: item.description || '',
    });
    setModalVisible(true);
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadMenu(false);
  };

  // ─── RENDER TABS (SLIM & SLEEK) ────────────────────────
  const renderTabs = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabContainer}
    >
      {CATEGORIES.map(cat => {
        const isActive = activeCategory === cat.id;
        const count = menu.filter(
          item => cat.id === 'All' || item.mealType === cat.id,
        ).length;
        return (
          <Pressable
            key={cat.id}
            style={[styles.tab, isActive && styles.activeTab]}
            onPress={() => setActiveCategory(cat.id)}
          >
            <Ionicons
              name={cat.icon}
              size={18}
              color={isActive ? COLORS.white : COLORS.muted}
            />
            <Text style={[styles.tabText, isActive && styles.activeTabText]}>
              {cat.label}
            </Text>
            <View style={[styles.tabBadge, isActive && styles.activeTabBadge]}>
              <Text
                style={[
                  styles.tabBadgeText,
                  isActive && styles.activeTabBadgeText,
                ]}
              >
                {count}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  // ─── EMPTY STATE ─────────────────────────────────────────
  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="restaurant-outline" size={64} color={COLORS.muted} />
      <Text style={styles.emptyTitle}>No dishes found</Text>
      <Text style={styles.emptySubtitle}>
        {activeCategory === 'All'
          ? 'Start adding your delicious dishes!'
          : `No dishes in "${activeCategory}" category`}
      </Text>
      <Pressable style={styles.emptyAddBtn} onPress={openAddModal}>
        <Ionicons name="add" size={18} color={COLORS.white} />
        <Text style={styles.emptyAddText}>Add New Dish</Text>
      </Pressable>
    </View>
  );

  // ─── MODAL ────────────────────────────────────────────────
  const renderModal = () => (
    <Modal visible={modalVisible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {editingItem ? 'Edit Dish' : 'Add New Dish'}
            </Text>
            <Pressable
              onPress={() => {
                setModalVisible(false);
                resetForm();
              }}
            >
              <Ionicons name="close" size={24} color={COLORS.title} />
            </Pressable>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            <Pressable
              style={styles.imageUpload}
              onPress={() => Alert.alert('Meal image', 'Enter an image URL below.')}
            >
              {formData.image ? (
                <Image
                  source={{ uri: formData.image }}
                  style={styles.uploadedImage}
                />
              ) : (
                <>
                  <Ionicons
                    name="camera-outline"
                    size={32}
                    color={COLORS.muted}
                  />
                  <Text style={styles.uploadText}>Add Image</Text>
                </>
              )}
            </Pressable>

            <TextInput
              style={styles.input}
              placeholder="Dish Name *"
              placeholderTextColor="#9ca3af"
              value={formData.name}
              onChangeText={text => setFormData({ ...formData, name: text })}
            />
            <TextInput
              style={styles.input}
              placeholder="Price *"
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={formData.price}
              onChangeText={text => setFormData({ ...formData, price: text })}
            />
            <TextInput
              style={styles.input}
              placeholder="Image URL (optional)"
              placeholderTextColor="#9ca3af"
              value={formData.image}
              onChangeText={text => setFormData({ ...formData, image: text })}
              autoCapitalize="none"
              keyboardType="url"
            />
            <TextInput
              style={styles.input}
              placeholder="Description (optional)"
              placeholderTextColor="#9ca3af"
              value={formData.description}
              onChangeText={text =>
                setFormData({ ...formData, description: text })
              }
            />

            <View style={styles.categorySelector}>
              <Text style={styles.categoryLabel}>Meal time</Text>
              <View style={styles.categoryOptions}>
                {['breakfast', 'lunch', 'dinner', 'all'].map(mealType => (
                  <Pressable
                    key={mealType}
                    style={[
                      styles.categoryChip,
                      formData.mealType === mealType &&
                        styles.categoryChipActive,
                    ]}
                    onPress={() =>
                      setFormData({ ...formData, mealType })
                    }
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        formData.mealType === mealType &&
                          styles.categoryChipTextActive,
                      ]}
                    >
                      {mealType === 'all'
                        ? 'All'
                        : mealType.charAt(0).toUpperCase() +
                          mealType.slice(1)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.categorySelector}>
              <Text style={styles.categoryLabel}>Food category</Text>
              <View style={styles.categoryOptions}>
                {['veg', 'non-veg', 'both'].map(category => (
                  <Pressable
                    key={category}
                    style={[
                      styles.categoryChip,
                      formData.category === category &&
                        styles.categoryChipActive,
                    ]}
                    onPress={() => setFormData({ ...formData, category })}
                  >
                    <Text
                      style={[
                        styles.categoryChipText,
                        formData.category === category &&
                          styles.categoryChipTextActive,
                      ]}
                    >
                      {category}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.modalActions}>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: '#e5e7eb' }]}
                onPress={() => {
                  setModalVisible(false);
                  resetForm();
                }}
              >
                <Text style={{ color: COLORS.text, fontWeight: '600' }}>
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, { backgroundColor: COLORS.primary }]}
                onPress={editingItem ? editItem : addItem}
                disabled={saving}
              >
                <Text style={{ color: COLORS.white, fontWeight: '700' }}>
                  {saving ? 'Saving…' : editingItem ? 'Update' : 'Add'}
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>My Menu</Text>
          <Pressable style={styles.addBtn} onPress={openAddModal}>
            <LinearGradient
              colors={[COLORS.primary, COLORS.primaryDark]}
              style={styles.addBtnGradient}
            >
              <Ionicons name="add" size={28} color={COLORS.white} />
            </LinearGradient>
          </Pressable>
        </View>

        {/* Category Tabs - SLIM & SLEEK */}
        {renderTabs()}

        {/* Menu List */}
        {loading ? (
          <ActivityIndicator color={COLORS.primary} style={styles.loader} />
        ) : (
          <FlatList
            data={filteredMenu}
            keyExtractor={item => item.id}
            renderItem={({ item }) => (
              <MenuCard
                item={item}
                onToggle={toggleAvailability}
                onEdit={openEditModal}
                onDelete={deleteItem}
                onPress={() => navigation.navigate('MenuItemDetail', { item })}
              />
            )}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={renderEmpty}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                colors={[COLORS.primary]}
                tintColor={COLORS.primary}
              />
            }
          />
        )}
      </View>

      {/* Modal */}
      {renderModal()}
    </SafeAreaView>
  );
};

// ─── STYLES ──────────────────────────────────────────────
const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 8 },

  // ─── HEADER ──────────────────────────────────────────────
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    color: COLORS.title,
  },
  addBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  addBtnGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // ─── TABS (SLIM & SLEEK) ─────────────────────────────
  tabContainer: {
    paddingVertical: 6,
    marginBottom: 12,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 24,
    backgroundColor: '#f0ece8',
    marginRight: 8,
    gap: 5,
    height: 40,
    alignSelf: 'center',
  },
  activeTab: {
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  activeTabText: {
    color: COLORS.white,
  },
  tabBadge: {
    backgroundColor: 'rgba(0,0,0,0.06)',
    borderRadius: 12,
    paddingHorizontal: 6,
    minWidth: 20,
    alignItems: 'center',
    paddingVertical: 1,
  },
  activeTabBadge: {
    backgroundColor: 'rgba(255,255,255,0.25)',
  },
  tabBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.text,
  },
  activeTabBadgeText: {
    color: COLORS.white,
  },

  // ─── MENU CARD ──────────────────────────────────────────
  listContent: {
    paddingBottom: 80,
  },
  menuCardWrapper: {
    marginBottom: 12,
  },
  menuCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  colorStrip: {
    width: 6,
    height: '100%',
  },
  cardMain: {
    flex: 1,
    padding: 10,
  },
  cardRow: {
    flexDirection: 'row',
  },
  dishImage: {
    width: 70,
    height: 70,
    borderRadius: 12,
    marginRight: 10,
    backgroundColor: '#f0ece8',
  },
  cardInfo: {
    flex: 1,
    justifyContent: 'space-between',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dishName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.title,
  },
  dishPrice: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.primary,
  },
  dishCategory: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  toggleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toggleLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.text,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 6,
  },
  actionBtn: {
    padding: 6,
    borderRadius: 8,
  },

  // ─── EXPAND / SUB-ITEMS ──────────────────────────────────
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    marginTop: 6,
    backgroundColor: COLORS.soft,
    borderRadius: 10,
    gap: 6,
  },
  expandBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  subItemsContainer: {
    marginTop: 8,
    paddingHorizontal: 4,
    backgroundColor: '#faf8f7',
    borderRadius: 10,
    paddingVertical: 8,
  },
  subItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 3,
    paddingHorizontal: 8,
  },
  subItemName: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    marginLeft: 6,
  },
  subItemQty: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '500',
  },

  // ─── EMPTY STATE ─────────────────────────────────────────
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.title,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginTop: 4,
    textAlign: 'center',
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 30,
    marginTop: 16,
    gap: 6,
  },
  emptyAddText: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },

  // ─── MODAL ───────────────────────────────────────────────
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  modalContent: {
    backgroundColor: COLORS.white,
    borderRadius: 20,
    padding: 20,
    width: '100%',
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.title,
  },
  imageUpload: {
    height: 100,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: COLORS.border,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    backgroundColor: '#faf8f7',
    overflow: 'hidden',
  },
  uploadedImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  uploadText: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 4,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    marginBottom: 12,
    backgroundColor: COLORS.white,
  },
  categorySelector: {
    marginBottom: 16,
  },
  categoryLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 6,
  },
  categoryOptions: {
    flexDirection: 'row',
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#f0ece8',
  },
  categoryChipActive: {
    backgroundColor: COLORS.primary,
  },
  categoryChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
  },
  categoryChipTextActive: {
    color: COLORS.white,
  },
  subItemsSection: {
    marginBottom: 16,
  },
  subItemsLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 6,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  modalBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
  },
});

export default MenuScreen;
