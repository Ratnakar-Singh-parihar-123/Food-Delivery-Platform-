import AppText from '../../components/common/AppText';
import AppTextInput from '../../components/common/AppTextInput';
import React, { useMemo, useRef, useState } from 'react';

import { Animated, Easing, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, View } from "react-native";

import Ionicons from '@react-native-vector-icons/ionicons';
import { SafeAreaView } from 'react-native-safe-area-context';

import ScreenHeader from '../../components/ScreenHeader';
import { useAppUI } from '../../context/AppUIContext';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';

const PAYMENT_TYPES = [
  {
    id: 'upi',
    title: 'UPI',
    subtitle: 'Google Pay, PhonePe, Paytm',
    icon: 'phone-portrait-outline',
  },
  {
    id: 'card',
    title: 'Card',
    subtitle: 'Credit or debit card',
    icon: 'card-outline',
  },
];

const EMPTY_UPI_FORM = {
  upiId: '',
  holderName: '',
};

const EMPTY_CARD_FORM = {
  cardNumber: '',
  holderName: '',
  expiry: '',
  cvv: '',
};

export default function PaymentsScreen({ navigation }) {
  const { colors, isDark } = useAppTheme();
  const {
    savedPayments,
    addSavedPayment,
    updateSavedPayment,
    removeSavedPayment,
    setPrimaryPayment: setPrimarySavedPayment,
  } = useAppUI();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  const payments = useMemo(
    () => [
      ...savedPayments,
      {
        id: 'cod',
        type: 'cod',
        title: 'Cash on delivery',
        subtitle: 'Pay when your order arrives',
        icon: 'cash-outline',
        isPrimary: false,
        isFixed: true,
      },
    ],
    [savedPayments],
  );

  const [modalVisible, setModalVisible] = useState(false);
  const [paymentType, setPaymentType] = useState('upi');

  const [upiForm, setUpiForm] = useState(EMPTY_UPI_FORM);
  const [cardForm, setCardForm] = useState(EMPTY_CARD_FORM);

  const [errors, setErrors] = useState({});
  const [editingId, setEditingId] = useState(null);

  const modalTranslateY = useRef(new Animated.Value(-600)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  const modalTitle = editingId ? 'Edit payment method' : 'Add payment method';

  const selectedPaymentType = useMemo(
    () => PAYMENT_TYPES.find(type => type.id === paymentType),
    [paymentType],
  );

  const openModalAnimation = () => {
    setModalVisible(true);

    requestAnimationFrame(() => {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 1,
          duration: 220,
          useNativeDriver: true,
        }),

        Animated.spring(modalTranslateY, {
          toValue: 0,
          damping: 12,
          stiffness: 150,
          mass: 0.8,
          useNativeDriver: true,
        }),
      ]).start();
    });
  };

  const openAddModal = () => {
    setEditingId(null);
    setPaymentType('upi');
    setUpiForm(EMPTY_UPI_FORM);
    setCardForm(EMPTY_CARD_FORM);
    setErrors({});

    openModalAnimation();
  };

  const openEditModal = payment => {
    if (payment.isFixed || payment.type === 'cod') {
      return;
    }

    setEditingId(payment.id);
    setPaymentType(payment.type);
    setErrors({});

    if (payment.type === 'upi') {
      setUpiForm({
        upiId: payment.upiId || '',
        holderName: payment.holderName || '',
      });

      setCardForm(EMPTY_CARD_FORM);
    }

    if (payment.type === 'card') {
      setCardForm({
        cardNumber: '',
        holderName: payment.holderName || '',
        expiry: payment.expiry || '',
        cvv: '',
      });

      setUpiForm(EMPTY_UPI_FORM);
    }

    openModalAnimation();
  };

  const closeModal = () => {
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),

      Animated.timing(modalTranslateY, {
        toValue: -600,
        duration: 260,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setModalVisible(false);
      setEditingId(null);
      setErrors({});
      setUpiForm(EMPTY_UPI_FORM);
      setCardForm(EMPTY_CARD_FORM);

      backdropOpacity.setValue(0);
      modalTranslateY.setValue(-600);
    });
  };

  const updateUpiForm = (field, value) => {
    setUpiForm(current => ({
      ...current,
      [field]: value,
    }));

    setErrors(current => ({
      ...current,
      [field]: '',
    }));
  };

  const updateCardForm = (field, value) => {
    setCardForm(current => ({
      ...current,
      [field]: value,
    }));

    setErrors(current => ({
      ...current,
      [field]: '',
    }));
  };

  const formatCardNumber = value => {
    const cleaned = value.replace(/[^0-9]/g, '').slice(0, 16);

    return cleaned.replace(/(.{4})/g, '$1 ').trim();
  };

  const formatExpiry = value => {
    const cleaned = value.replace(/[^0-9]/g, '').slice(0, 4);

    if (cleaned.length <= 2) {
      return cleaned;
    }

    return `${cleaned.slice(0, 2)}/${cleaned.slice(2)}`;
  };

  const validateUpi = () => {
    const nextErrors = {};

    const upiRegex = /^[a-zA-Z0-9.\-_]{2,}@[a-zA-Z]{2,}$/;

    if (!upiForm.holderName.trim()) {
      nextErrors.holderName = 'Account holder name is required.';
    }

    if (!upiForm.upiId.trim()) {
      nextErrors.upiId = 'UPI ID is required.';
    } else if (!upiRegex.test(upiForm.upiId.trim())) {
      nextErrors.upiId = 'Please enter a valid UPI ID (e.g. name@okhdfcbank).';
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const validateCard = () => {
    const nextErrors = {};

    const cleanCardNumber = cardForm.cardNumber.replace(/[^0-9]/g, '');

    if (!cardForm.holderName.trim()) {
      nextErrors.holderName = 'Card holder name is required.';
    }

    if (cleanCardNumber.length !== 16) {
      nextErrors.cardNumber = 'Please enter a valid 16-digit card number.';
    }

    if (!/^(0[1-9]|1[0-2])\/\d{2}$/.test(cardForm.expiry)) {
      nextErrors.expiry = 'Please enter a valid expiry date in MM/YY format.';
    }

    if (!editingId && cardForm.cvv.length !== 3) {
      nextErrors.cvv = 'Please enter a valid 3-digit CVV.';
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  };

  const handleSavePayment = () => {
    if (paymentType === 'upi') {
      if (!validateUpi()) {
        return;
      }

      const paymentData = {
        type: 'upi',
        title: 'UPI',
        upiId: upiForm.upiId.trim(),
        holderName: upiForm.holderName.trim(),
        icon: 'phone-portrait-outline',
      };

      savePayment(paymentData);
      return;
    }

    if (paymentType === 'card') {
      if (!validateCard()) {
        return;
      }

      const cleanCardNumber = cardForm.cardNumber.replace(/[^0-9]/g, '');

      const paymentData = {
        type: 'card',
        title: detectCardName(cleanCardNumber),
        cardNumber: cleanCardNumber.slice(-4),
        holderName: cardForm.holderName.trim(),
        expiry: cardForm.expiry,
        icon: 'card-outline',
      };

      savePayment(paymentData);
    }
  };

  const savePayment = paymentData => {
    if (editingId) {
      updateSavedPayment(editingId, paymentData);
    } else {
      addSavedPayment({
        id: `${paymentData.type}-${Date.now()}`,
        ...paymentData,
        isFixed: false,
      });
    }

    closeModal();
  };

  const detectCardName = cardNumber => {
    if (cardNumber.startsWith('4')) {
      return 'Visa Card';
    }

    if (
      cardNumber.startsWith('51') ||
      cardNumber.startsWith('52') ||
      cardNumber.startsWith('53') ||
      cardNumber.startsWith('54') ||
      cardNumber.startsWith('55')
    ) {
      return 'Mastercard';
    }

    if (cardNumber.startsWith('60')) {
      return 'RuPay Card';
    }

    return 'Bank Card';
  };

  const setPrimaryPayment = paymentId => {
    setPrimarySavedPayment(paymentId);
  };

  const removePayment = paymentId => {
    removeSavedPayment(paymentId);
  };

  const getPaymentSubtitle = payment => {
    if (payment.type === 'upi') {
      return payment.upiId;
    }

    if (payment.type === 'card') {
      return `•••• •••• •••• ${payment.cardNumber}  •  Expires ${payment.expiry}`;
    }

    return payment.subtitle;
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={COLORS.background}
      />

      <ScreenHeader
        navigation={navigation}
        title="Payments"
        subtitle={`${payments.length} payment methods available`}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View style={styles.walletCard}>
          <View style={styles.walletGlowOne} />
          <View style={styles.walletGlowTwo} />

          <View style={styles.walletTop}>
            <View style={styles.walletIcon}>
              <Ionicons
                name="card-outline"
                size={23}
                color={COLORS.onPrimary}
              />
            </View>

            <View style={styles.walletContent}>
              <AppText style={styles.walletLabel}>Payment methods</AppText>
              <AppText style={styles.walletBalance}>
                Manage your saved payment methods
              </AppText>
            </View>
          </View>

          <View style={styles.walletDivider} />

          <View style={styles.walletInfo}>
            <Ionicons
              name="shield-checkmark-outline"
              size={15}
              color={COLORS.onImage}
            />

            <AppText style={styles.walletInfoText}>
              Add or update payment methods for future checkouts
            </AppText>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <View>
            <AppText style={styles.sectionTitle}>Saved methods</AppText>

            <AppText style={styles.sectionSubtitle}>
              Choose how you prefer to pay at checkout
            </AppText>
          </View>

          <View style={styles.secureBadge}>
            <Ionicons name="lock-closed" size={13} color={COLORS.success} />

            <AppText style={styles.secureBadgeText}>SECURE</AppText>
          </View>
        </View>

        <View style={styles.paymentList}>
          {payments.map(payment => (
            <View key={payment.id} style={styles.paymentCard}>
              <View style={styles.paymentTop}>
                <View
                  style={[
                    styles.paymentIcon,
                    payment.type === 'cod' && styles.paymentIconCash,
                  ]}
                >
                  <Ionicons
                    name={payment.icon}
                    size={22}
                    color={
                      payment.type === 'cod' ? COLORS.success : COLORS.primary
                    }
                  />
                </View>

                <View style={styles.paymentContent}>
                  <View style={styles.paymentTitleRow}>
                    <AppText style={styles.paymentTitle}>{payment.title}</AppText>

                    {payment.isPrimary ? (
                      <View style={styles.primaryBadge}>
                        <Ionicons
                          name="checkmark-circle"
                          size={12}
                          color={COLORS.success}
                        />

                        <AppText style={styles.primaryBadgeText}>Primary</AppText>
                      </View>
                    ) : null}
                  </View>

                  <AppText style={styles.paymentSubtitle}>
                    {getPaymentSubtitle(payment)}
                  </AppText>

                  {payment.holderName ? (
                    <AppText style={styles.holderName}>{payment.holderName}</AppText>
                  ) : null}
                </View>
              </View>

              <View style={styles.paymentDivider} />

              <View style={styles.paymentActions}>
                {!payment.isPrimary && payment.type !== 'cod' ? (
                  <Pressable
                    onPress={() => setPrimaryPayment(payment.id)}
                    style={({ pressed }) => [
                      styles.primaryButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={16}
                      color={COLORS.primary}
                    />

                    <AppText style={styles.primaryButtonText}>Set primary</AppText>
                  </Pressable>
                ) : (
                  <View style={styles.paymentStatus}>
                    <Ionicons
                      name={
                        payment.type === 'cod'
                          ? 'cash-outline'
                          : 'shield-checkmark-outline'
                      }
                      size={15}
                      color={
                        payment.type === 'cod' ? COLORS.success : COLORS.success
                      }
                    />

                    <AppText style={styles.paymentStatusText}>
                      {payment.type === 'cod'
                        ? 'Available on eligible orders'
                        : 'Preferred method'}
                    </AppText>
                  </View>
                )}

                {!payment.isFixed ? (
                  <View style={styles.actionRight}>
                    <Pressable
                      onPress={() => openEditModal(payment)}
                      style={({ pressed }) => [
                        styles.iconButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="create-outline"
                        size={18}
                        color={COLORS.title}
                      />
                    </Pressable>

                    <Pressable
                      onPress={() => removePayment(payment.id)}
                      style={({ pressed }) => [
                        styles.iconButton,
                        styles.deleteButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={18}
                        color={COLORS.danger}
                      />
                    </Pressable>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
        </View>

        <Pressable
          onPress={openAddModal}
          style={({ pressed }) => [
            styles.addPaymentButton,
            pressed && styles.addPaymentButtonPressed,
          ]}
        >
          <View style={styles.addPaymentIcon}>
            <Ionicons name="add" size={22} color={COLORS.primary} />
          </View>

          <View style={styles.addPaymentContent}>
            <AppText style={styles.addPaymentTitle}>Add payment method</AppText>

            <AppText style={styles.addPaymentSubtitle}>
              Securely save your cards or UPI for faster checkout
            </AppText>
          </View>

          <Ionicons
            name="arrow-forward"
            size={19}
            color={COLORS.onPrimary}
          />
        </Pressable>

        <View style={styles.securityNote}>
          <Ionicons
            name="shield-checkmark-outline"
            size={20}
            color={COLORS.success}
          />

          <AppText style={styles.securityNoteText}>
            FoodMitra never stores your complete CVV or shares your payment credentials.
          </AppText>
        </View>
      </ScrollView>

      <Modal
        visible={modalVisible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.modalRoot}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Animated.View
            style={[
              styles.backdrop,
              {
                opacity: backdropOpacity,
              },
            ]}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={closeModal} />
          </Animated.View>

          <Animated.View
            style={[
              styles.modalCard,
              {
                transform: [
                  {
                    translateY: modalTranslateY,
                  },
                ],
              },
            ]}
          >
            <SafeAreaView style={styles.modalSafeArea} edges={['top']}>
              <View style={styles.modalHeader}>
                <View>
                  <AppText style={styles.modalEyebrow}>SECURE PAYMENT</AppText>

                  <AppText style={styles.modalTitle}>{modalTitle}</AppText>
                </View>

                <Pressable onPress={closeModal} style={styles.closeButton}>
                  <Ionicons name="close" size={21} color={COLORS.title} />
                </Pressable>
              </View>

              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalContent}
              >
                {!editingId ? (
                  <>
                    <AppText style={styles.fieldSectionTitle}>
                      Select payment type
                    </AppText>

                    <View style={styles.paymentTypeRow}>
                      {PAYMENT_TYPES.map(type => {
                        const selected = paymentType === type.id;

                        return (
                          <Pressable
                            key={type.id}
                            onPress={() => {
                              setPaymentType(type.id);
                              setErrors({});
                            }}
                            style={[
                              styles.paymentTypeButton,
                              selected && styles.paymentTypeButtonSelected,
                            ]}
                          >
                            <View
                              style={[
                                styles.paymentTypeIcon,
                                selected && styles.paymentTypeIconSelected,
                              ]}
                            >
                              <Ionicons
                                name={type.icon}
                                size={21}
                                color={selected ? COLORS.onPrimary : COLORS.primary}
                              />
                            </View>

                            <AppText
                              style={[
                                styles.paymentTypeTitle,
                                selected && styles.paymentTypeTitleSelected,
                              ]}
                            >
                              {type.title}
                            </AppText>

                            <AppText
                              style={[
                                styles.paymentTypeSubtitle,
                                selected && styles.paymentTypeSubtitleSelected,
                              ]}
                            >
                              {type.subtitle}
                            </AppText>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                ) : null}

                <View style={styles.selectedTypeCard}>
                  <View style={styles.selectedTypeIcon}>
                    <Ionicons
                      name={selectedPaymentType?.icon}
                      size={21}
                      color={COLORS.primary}
                    />
                  </View>

                  <View>
                    <AppText style={styles.selectedTypeLabel}>
                      {selectedPaymentType?.title}
                    </AppText>

                    <AppText style={styles.selectedTypeSubtitle}>
                      {selectedPaymentType?.subtitle}
                    </AppText>
                  </View>
                </View>

                {paymentType === 'upi' ? (
                  <>
                    <FormInput
                      icon="person-outline"
                      label="Account holder name"
                      placeholder="UPI account holder name"
                      value={upiForm.holderName}
                      error={errors.holderName}
                      autoCapitalize="words"
                      onChangeText={value => updateUpiForm('holderName', value)}
                    />

                    <FormInput
                      icon="at-outline"
                      label="UPI ID"
                      placeholder="example@upi"
                      value={upiForm.upiId}
                      error={errors.upiId}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      onChangeText={value =>
                        updateUpiForm('upiId', value.replace(/\s/g, ''))
                      }
                    />

                    <View style={styles.infoBox}>
                      <Ionicons
                        name="information-circle-outline"
                        size={18}
                        color={COLORS.primary}
                      />

                      <AppText style={styles.infoBoxText}>
                        UPI ID verify karne ke baad payment method save hoga.
                      </AppText>
                    </View>
                  </>
                ) : (
                  <>
                    <FormInput
                      icon="person-outline"
                      label="Card holder name"
                      placeholder="Name as shown on card"
                      value={cardForm.holderName}
                      error={errors.holderName}
                      autoCapitalize="characters"
                      onChangeText={value =>
                        updateCardForm('holderName', value)
                      }
                    />

                    <FormInput
                      icon="card-outline"
                      label="Card number"
                      placeholder="0000 0000 0000 0000"
                      value={cardForm.cardNumber}
                      error={errors.cardNumber}
                      keyboardType="number-pad"
                      maxLength={19}
                      onChangeText={value =>
                        updateCardForm('cardNumber', formatCardNumber(value))
                      }
                    />

                    <View style={styles.twoColumnRow}>
                      <View style={styles.halfField}>
                        <FormInput
                          icon="calendar-outline"
                          label="Expiry"
                          placeholder="MM/YY"
                          value={cardForm.expiry}
                          error={errors.expiry}
                          keyboardType="number-pad"
                          maxLength={5}
                          onChangeText={value =>
                            updateCardForm('expiry', formatExpiry(value))
                          }
                        />
                      </View>

                      <View style={styles.halfField}>
                        <FormInput
                          icon="lock-closed-outline"
                          label="CVV"
                          placeholder="•••"
                          value={cardForm.cvv}
                          error={errors.cvv}
                          keyboardType="number-pad"
                          maxLength={3}
                          secureTextEntry
                          onChangeText={value =>
                            updateCardForm('cvv', value.replace(/[^0-9]/g, ''))
                          }
                        />
                      </View>
                    </View>

                    <View style={styles.infoBox}>
                      <Ionicons
                        name="lock-closed-outline"
                        size={17}
                        color={COLORS.success}
                      />

                      <AppText style={styles.infoBoxText}>
                        CVV sirf verification ke liye use hoga aur save nahi
                        kiya jayega.
                      </AppText>
                    </View>
                  </>
                )}

                <Pressable
                  onPress={handleSavePayment}
                  style={({ pressed }) => [
                    styles.saveButton,
                    pressed && styles.saveButtonPressed,
                  ]}
                >
                  <AppText style={styles.saveButtonText}>
                    {editingId
                      ? 'Update payment method'
                      : 'Save payment method'}
                  </AppText>

                  <View style={styles.saveIcon}>
                    <Ionicons
                      name="checkmark"
                      size={20}
                      color={COLORS.primary}
                    />
                  </View>
                </Pressable>
              </ScrollView>
            </SafeAreaView>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

function FormInput({ icon, label, error, style, ...inputProps }) {
  const { colors } = useAppTheme();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS), [COLORS]);
  return (
    <View style={[styles.fieldWrapper, style]}>
      <AppText style={styles.fieldLabel}>{label}</AppText>

      <View
        style={[styles.inputContainer, error && styles.inputContainerError]}
      >
        <View style={styles.inputIcon}>
          <Ionicons
            name={icon}
            size={18}
            color={error ? COLORS.danger : COLORS.primary}
          />
        </View>

        <AppTextInput
          {...inputProps}
          style={styles.input}
          placeholderTextColor={COLORS.subtle}
          selectionColor={COLORS.primary}
        />
      </View>

      {error ? (
        <View style={styles.errorRow}>
          <Ionicons
            name="alert-circle-outline"
            size={14}
            color={COLORS.danger}
          />

          <AppText style={styles.errorText}>{error}</AppText>
        </View>
      ) : null}
    </View>
  );
}

const createStyles = COLORS => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  content: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 130,
  },

  walletCard: {
    padding: 17,
    overflow: 'hidden',
    borderRadius: 26,
    backgroundColor: COLORS.primaryDark,
    shadowColor: COLORS.primaryShadow,
    shadowOffset: {
      width: 0,
      height: 12,
    },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },

  walletGlowOne: {
    position: 'absolute',
    top: -60,
    right: -25,
    width: 155,
    height: 155,
    borderRadius: 78,
    backgroundColor: COLORS.primaryShadow,
  },

  walletGlowTwo: {
    position: 'absolute',
    left: -60,
    bottom: -85,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },

  walletTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  walletIcon: {
    width: 50,
    height: 50,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.primary,
  },

  walletContent: {
    flex: 1,
    marginLeft: 12,
  },

  walletLabel: {
    color: COLORS.onImage,
    fontSize: 16,
    fontWeight: '900',
  },

  walletBalance: {
    marginTop: 5,
    color: COLORS.onImage,
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '500',
  },

  walletDivider: {
    height: 1,
    marginVertical: 15,
    backgroundColor: COLORS.borderOverlay,
  },

  walletInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  walletInfoText: {
    marginLeft: 7,
    color: COLORS.onImage,
    fontSize: 8.5,
    fontWeight: '600',
  },

  sectionHeader: {
    marginTop: 25,
    marginBottom: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  sectionTitle: {
    color: COLORS.title,
    fontSize: 17,
    fontWeight: '900',
  },

  sectionSubtitle: {
    marginTop: 4,
    color: COLORS.muted,
    fontSize: 9,
  },

  secureBadge: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    backgroundColor: COLORS.successLight,
  },

  secureBadgeText: {
    marginLeft: 4,
    color: COLORS.success,
    fontSize: 7.5,
    fontWeight: '900',
  },

  paymentList: {
    gap: 13,
  },

  paymentCard: {
    padding: 15,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
    shadowColor: COLORS.shadowColor,
    shadowOffset: {
      width: 0,
      height: 8,
    },
    shadowOpacity: 0.05,
    shadowRadius: 14,
    elevation: 3,
  },

  paymentTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  paymentIcon: {
    width: 49,
    height: 49,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.soft,
  },

  paymentIconCash: {
    backgroundColor: COLORS.successLight,
  },

  paymentContent: {
    flex: 1,
    marginLeft: 12,
  },

  paymentTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  paymentTitle: {
    color: COLORS.title,
    fontSize: 12.5,
    fontWeight: '900',
  },

  primaryBadge: {
    marginLeft: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: COLORS.successLight,
  },

  primaryBadgeText: {
    marginLeft: 3,
    color: COLORS.success,
    fontSize: 7.5,
    fontWeight: '900',
  },

  paymentSubtitle: {
    marginTop: 6,
    color: COLORS.muted,
    fontSize: 9.5,
    lineHeight: 14,
  },

  holderName: {
    marginTop: 5,
    color: COLORS.text,
    fontSize: 8.5,
    fontWeight: '700',
  },

  paymentDivider: {
    height: 1,
    marginVertical: 14,
    backgroundColor: COLORS.border,
  },

  paymentActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  primaryButton: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 11,
    backgroundColor: COLORS.soft,
  },

  primaryButtonText: {
    marginLeft: 5,
    color: COLORS.primary,
    fontSize: 8.5,
    fontWeight: '900',
  },

  paymentStatus: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  paymentStatusText: {
    marginLeft: 5,
    color: COLORS.success,
    fontSize: 8.5,
    fontWeight: '800',
  },

  actionRight: {
    flexDirection: 'row',
    gap: 8,
  },

  iconButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  deleteButton: {
    borderColor: COLORS.dangerBorder,
    backgroundColor: COLORS.dangerLight,
  },

  addPaymentButton: {
    minHeight: 66,
    marginTop: 18,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 21,
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 7,
  },

  addPaymentButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },

  addPaymentIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },

  addPaymentContent: {
    flex: 1,
    marginLeft: 11,
  },

  addPaymentTitle: {
    color: COLORS.onPrimary,
    fontSize: 12.5,
    fontWeight: '900',
  },

  addPaymentSubtitle: {
    marginTop: 4,
    color: COLORS.onImage,
    fontSize: 8.5,
  },

  securityNote: {
    marginTop: 17,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
    backgroundColor: COLORS.successLight,
  },

  securityNoteText: {
    flex: 1,
    marginLeft: 9,
    color: COLORS.success,
    fontSize: 8.5,
    lineHeight: 13,
  },

  pressed: {
    opacity: 0.76,
    transform: [{ scale: 0.97 }],
  },

  modalRoot: {
    flex: 1,
    justifyContent: 'flex-start',
  },

  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.scrim,
  },

  modalCard: {
    maxHeight: '92%',
    overflow: 'hidden',
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    backgroundColor: COLORS.background,
    shadowColor: COLORS.shadowColor,
    shadowOffset: {
      width: 0,
      height: 16,
    },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 20,
  },

  modalSafeArea: {
    backgroundColor: COLORS.background,
  },

  modalHeader: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  modalEyebrow: {
    color: COLORS.primary,
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1,
  },

  modalTitle: {
    marginTop: 4,
    color: COLORS.title,
    fontSize: 20,
    fontWeight: '900',
  },

  closeButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  modalContent: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 40,
  },

  fieldSectionTitle: {
    marginBottom: 11,
    color: COLORS.title,
    fontSize: 11,
    fontWeight: '900',
  },

  paymentTypeRow: {
    marginBottom: 18,
    flexDirection: 'row',
    gap: 11,
  },

  paymentTypeButton: {
    flex: 1,
    minHeight: 116,
    padding: 13,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.soft,
  },

  paymentTypeButtonSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },

  paymentTypeIcon: {
    width: 39,
    height: 39,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },

  paymentTypeIconSelected: {
    backgroundColor: COLORS.overlaySurface,
  },

  paymentTypeTitle: {
    marginTop: 10,
    color: COLORS.title,
    fontSize: 12,
    fontWeight: '900',
  },

  paymentTypeTitleSelected: {
    color: COLORS.onPrimary,
  },

  paymentTypeSubtitle: {
    marginTop: 5,
    color: COLORS.muted,
    fontSize: 8,
    lineHeight: 12,
  },

  paymentTypeSubtitleSelected: {
    color: COLORS.onImage,
  },

  selectedTypeCard: {
    marginBottom: 18,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 17,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  selectedTypeIcon: {
    width: 40,
    height: 40,
    marginRight: 10,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.soft,
  },

  selectedTypeLabel: {
    color: COLORS.title,
    fontSize: 11,
    fontWeight: '900',
  },

  selectedTypeSubtitle: {
    marginTop: 4,
    color: COLORS.muted,
    fontSize: 8.5,
  },

  fieldWrapper: {
    marginBottom: 15,
  },

  fieldLabel: {
    marginBottom: 8,
    color: COLORS.text,
    fontSize: 9.5,
    fontWeight: '800',
  },

  inputContainer: {
    height: 57,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 17,
    borderWidth: 1.3,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },

  inputContainerError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerLight,
  },

  inputIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.soft,
  },

  input: {
    flex: 1,
    marginLeft: 10,
    color: COLORS.title,
    fontSize: 11.5,
    fontWeight: '700',
  },

  errorRow: {
    marginTop: 6,
    marginLeft: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },

  errorText: {
    marginLeft: 5,
    color: COLORS.danger,
    fontSize: 8.5,
    fontWeight: '700',
  },

  twoColumnRow: {
    flexDirection: 'row',
    gap: 10,
  },

  halfField: {
    flex: 1,
  },

  infoBox: {
    marginBottom: 17,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primaryLight,
  },

  infoBoxText: {
    flex: 1,
    marginLeft: 8,
    color: COLORS.muted,
    fontSize: 8.5,
    lineHeight: 13,
  },

  saveButton: {
    height: 60,
    marginTop: 5,
    paddingHorizontal: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    shadowColor: COLORS.primary,
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 8,
  },

  saveButtonPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.985 }],
  },

  saveButtonText: {
    color: COLORS.onPrimary,
    fontSize: 13,
    fontWeight: '900',
  },

  saveIcon: {
    position: 'absolute',
    right: 13,
    width: 36,
    height: 36,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.white,
  },
});
