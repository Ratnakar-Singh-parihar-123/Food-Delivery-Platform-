import AppText from '../../components/common/AppText';
import HeartButton from '../../components/common/HeartButton';
import React, {
  useMemo,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  Animated,
  BackHandler,
  View,
  Image,
  Modal,
  Pressable,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  ScrollView,
  Linking,
  RefreshControl,
  Share,
  useWindowDimensions,
} from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from '@react-native-vector-icons/ionicons';
import {
  getPublicTiffinHouseById,
  getVendorById,
  getVendorItems,
} from '../../api/vendorApi';
import useDeliveryQuote from '../../hooks/useDeliveryQuote';
import { getScreenColors } from '../../theme/theme';
import { useAppTheme } from '../../theme/ThemeContext';
import RatingBadge from '../../components/RatingBadge';
import EmptyState from '../../components/EmptyState';
import DietaryBadge from '../../components/DietaryBadge';
import FloatingCartBar from '../FloatingCartBar';
import QuantityStepper from '../../components/QuantityStepper';
import { getCartItemIdentity, useAppUI } from '../../context/AppUIContext';
import { useFeedback } from '../../context/FeedbackContext';
import { formatDistanceDetails } from '../../utils/distanceUtils';
import { getFoodIsVegetarian } from '../../utils/dietaryUtils';
import { getFoodItemImageUri } from '../../utils/foodImageHelper';
import { normalizeVendorId } from '../../utils/vendorNavigation';
import {
  getActiveMenuCategoryId,
  getMenuCategoryScrollOffset,
} from '../../utils/menuCategoryNavigation';
import { SOCKET_BASE } from '../../config/api';

const DETAIL_MENU_PREVIEW_LIMIT = 4;
const VENDOR_DETAIL_CART_BOTTOM_OFFSET = 160;

const buildImageUrl = imagePath => {
  if (!imagePath) return null;
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) {
    return imagePath;
  }
  const baseUrl = SOCKET_BASE || 'http://192.168.2.137:9000';
  const path = imagePath.startsWith('/') ? imagePath : `/${imagePath}`;
  return `${baseUrl}${path}`;
};

const formatAddressText = value => {
  const parts = value
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
    .filter(
      (part, index, values) =>
        values.findIndex(
          candidate => candidate.toLowerCase() === part.toLowerCase(),
        ) === index,
    );
  const postalCodeIndex = parts.findIndex(part => /^\d{6}$/.test(part));
  return parts
    .slice(0, postalCodeIndex >= 0 ? postalCodeIndex + 1 : undefined)
    .join(', ');
};

const formatAddress = address => {
  if (!address) return 'Address not provided';
  if (typeof address === 'string') return formatAddressText(address);
  if (typeof address === 'object') {
    const formattedAddress = address.formattedAddress || address.fullAddress;
    if (typeof formattedAddress === 'string' && formattedAddress.trim()) {
      return formatAddressText(formattedAddress);
    }

    const primaryAddress =
      address.addressLine || address.line1 || address.street;
    if (typeof primaryAddress === 'string') {
      const primaryParts = primaryAddress
        .split(',')
        .map(part => part.trim())
        .filter(Boolean);
      if (primaryParts.length >= 3) {
        return formatAddressText(primaryAddress);
      }
    }

    const parts = [
      primaryAddress,
      address.landmark,
      address.city || address.locality,
      address.state || address.region,
      address.pincode || address.postalCode || address.zip,
    ]
      .filter(Boolean)
      .filter(
        (part, index, values) =>
          values.findIndex(
            value => value.trim().toLowerCase() === part.trim().toLowerCase(),
          ) === index,
      );
    return parts.length ? parts.join(', ') : 'Address not provided';
  }
  return 'Address not provided';
};

const getPhoneNumber = phone => {
  if (!phone) return null;
  if (typeof phone === 'string') return phone;
  if (typeof phone === 'object') {
    return phone.number || phone.phone || phone.mobile || null;
  }
  return null;
};

const formatMealTimings = mealTimings =>
  Object.entries(mealTimings || {})
    .filter(([, timing]) => timing?.start || timing?.end)
    .map(
      ([meal, timing]) =>
        `${meal[0].toUpperCase()}${meal.slice(1)}: ${timing.start || '—'}–${
          timing.end || '—'
        }`,
    )
    .join(' • ');

const GALLERY_AUTOPLAY_INTERVAL = 4500;
const GALLERY_RESUME_DELAY = 6000;

export default function VendorDetailScreen({ navigation, route }) {
  const { colors, isDark } = useAppTheme();
  const { showError } = useFeedback();
  const COLORS = useMemo(() => getScreenColors(colors), [colors]);
  const styles = useMemo(() => createStyles(COLORS, isDark), [COLORS, isDark]);
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { vendorId: rawVendorId, vendorType = 'vendor' } = route.params || {};
  const vendorId = normalizeVendorId(rawVendorId);
  const {
    addToCart,
    cartItems,
    decreaseCartItem,
    isFavourite,
    removeFromCart,
    selectedAddress,
    toggleFavourite,
  } = useAppUI();

  const [vendor, setVendor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailError, setDetailError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [failedImages, setFailedImages] = useState({});
  const [loadingImages, setLoadingImages] = useState({});
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [galleryViewerVisible, setGalleryViewerVisible] = useState(false);
  const [autoSlidePaused, setAutoSlidePaused] = useState(false);
  const [categoryDrawerVisible, setCategoryDrawerVisible] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState(null);
  const [categorySections, setCategorySections] = useState({});
  const [menuSectionsLoading, setMenuSectionsLoading] = useState(false);
  const drawerTranslateX = useRef(new Animated.Value(420)).current;
  const drawerOpacity = useRef(new Animated.Value(0)).current;
  const requestSequence = useRef(0);
  const requestController = useRef(null);
  const menuSectionController = useRef(null);
  const galleryScrollRef = useRef(null);
  const mainScrollRef = useRef(null);
  const sectionOffsets = useRef({});
  const pendingCategoryScroll = useRef(null);
  const viewerScrollRef = useRef(null);
  const activeGalleryIndexRef = useRef(0);
  const autoSlideIntervalRef = useRef(null);
  const resumeAutoSlideTimeout = useRef(null);

  const isTiffinHouse = vendorType === 'tiffinHouse';
  const vendorCartItems = useMemo(
    () =>
      cartItems.filter(item => {
        const itemVendorId =
          item.vendorId ||
          item.vendor?._id ||
          item.vendor ||
          item.tiffinHouse?._id ||
          item.tiffinHouse;
        const itemVendorType =
          item.vendorType || (item.tiffinHouse ? 'tiffinHouse' : 'vendor');
        return (
          String(itemVendorId) === String(vendorId) &&
          itemVendorType === vendorType
        );
      }),
    [cartItems, vendorId, vendorType],
  );
  const {
    quote: deliveryQuote,
    loading: deliveryQuoteLoading,
    error: deliveryQuoteError,
    retry: retryDeliveryQuote,
  } = useDeliveryQuote({
    items: vendorCartItems,
    deliveryAddress: selectedAddress,
    fallbackVendorId: vendorId,
    fallbackVendorType: vendorType,
    enabled: isFocused && Boolean(vendorId),
  });
  const favouriteVendor = useMemo(() => {
    if (!vendor) return null;
    const id = vendor._id || vendor.id || vendorId;
    return {
      ...vendor,
      id,
      vendorId: id,
      vendorType: isTiffinHouse ? 'tiffinHouse' : 'vendor',
      favoriteType: 'restaurant',
      name: vendor.businessName || vendor.name || 'Kitchen',
      image: buildImageUrl(vendor.profileImage),
    };
  }, [isTiffinHouse, vendor, vendorId]);
  const isLiked = favouriteVendor ? isFavourite(favouriteVendor) : false;

  const fetchVendor = useCallback(
    async (showLoading = true) => {
      const requestId = ++requestSequence.current;
      requestController.current?.abort();
      menuSectionController.current?.abort();
      sectionOffsets.current = {};
      pendingCategoryScroll.current = null;
      const controller = new AbortController();
      requestController.current = controller;
      if (!vendorId) {
        setVendor(null);
        setDetailError(
          'This restaurant link does not contain a valid vendor ID.',
        );
        setSelectedCategoryId(null);
        setCategorySections({});
        setMenuSectionsLoading(false);
        setCategoryDrawerVisible(false);
        setLoading(false);
        setRefreshing(false);
        return;
      }
      try {
        setDetailError('');
        if (showLoading) {
          setLoading(true);
          setVendor(null);
        } else setRefreshing(true);
        setCategorySections({});
        setMenuSectionsLoading(false);
        const response = isTiffinHouse
          ? await getPublicTiffinHouseById(vendorId, {
              signal: controller.signal,
            })
          : await getVendorById(vendorId, {
              params: { includeMenuItems: 'false' },
              signal: controller.signal,
            });
        if (response?.success !== true) {
          throw new Error(
            'The details service returned an unsuccessful response.',
          );
        }
        const meals = Array.isArray(response?.data?.meals)
          ? response.data.meals
          : [];
        const vendorData = isTiffinHouse
          ? {
              ...response?.data?.house,
              availableMeals: meals.length,
              categories: meals.length
                ? [
                    {
                      _id: 'available-meals',
                      name: 'Available Meals',
                      items: meals,
                    },
                  ]
                : [],
            }
          : response?.data?.vendor || response?.vendor || {};
        const responseVendorId = normalizeVendorId(vendorData);
        if (!responseVendorId || responseVendorId !== vendorId) {
          throw new Error('The details service returned an unexpected vendor.');
        }
        if (
          requestId === requestSequence.current &&
          !controller.signal.aborted
        ) {
          setVendor(vendorData);
          const nextCategories = Array.isArray(vendorData.categories)
            ? vendorData.categories
            : [];
          setSelectedCategoryId(
            nextCategories.length
              ? String(nextCategories[0].id || nextCategories[0]._id || '')
              : null,
          );
          setCategoryDrawerVisible(false);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.warn(
            'Failed to fetch vendor details:',
            error?.response?.status || error?.message || error,
          );
        }
        if (
          requestId === requestSequence.current &&
          !controller.signal.aborted &&
          showLoading
        ) {
          setVendor(null);
        }
        if (
          requestId === requestSequence.current &&
          !controller.signal.aborted
        ) {
          const status = error?.response?.status;
          setDetailError(
            status === 404
              ? `This ${
                  isTiffinHouse ? 'Tiffin House' : 'restaurant'
                } is no longer available.`
              : error?.response
              ? `Could not load ${
                  isTiffinHouse ? 'Tiffin House' : 'restaurant'
                } details. Please try again.`
              : 'Could not connect to the details service. Check your connection and try again.',
          );
          showError(
            'Unable to load kitchen',
            'See the message on this page and try again.',
          );
        }
      } finally {
        if (
          requestId === requestSequence.current &&
          !controller.signal.aborted
        ) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [isTiffinHouse, vendorId, showError],
  );

  useEffect(() => {
    fetchVendor(true);
    return () => {
      requestSequence.current += 1;
      requestController.current?.abort();
      menuSectionController.current?.abort();
    };
  }, [fetchVendor]);

  const handleVisitMenu = useCallback(
    categoryId => {
      navigation.navigate('VendorMenuScreen', {
        vendorId,
        vendorName:
          vendor?.businessName ||
          (isTiffinHouse ? 'Tiffin House' : 'Restaurant Menu'),
        vendorType,
        categoryId,
      });
    },
    [isTiffinHouse, navigation, vendor?.businessName, vendorId, vendorType],
  );

  const closeCategoryDrawer = useCallback(
    onClosed => {
      Animated.parallel([
        Animated.timing(drawerTranslateX, {
          toValue: Math.max(320, screenWidth * 0.82),
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(drawerOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (!finished) return;
        setCategoryDrawerVisible(false);
        if (typeof onClosed === 'function') onClosed();
      });
    },
    [drawerOpacity, drawerTranslateX, screenWidth],
  );

  useEffect(() => {
    if (!categoryDrawerVisible) return undefined;
    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      () => {
        closeCategoryDrawer();
        return true;
      },
    );
    return () => subscription.remove();
  }, [categoryDrawerVisible, closeCategoryDrawer]);

  const onRefresh = useCallback(() => {
    fetchVendor(false);
  }, [fetchVendor]);

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Order delicious food from ${
          vendor?.businessName || 'this restaurant'
        } on FoodMitra!`,
      });
    } catch (error) {
      // Ignore cancel
    }
  };

  const coverImage = isTiffinHouse
    ? buildImageUrl(vendor?.profileImage)
    : buildImageUrl(vendor?.coverImage || vendor?.image);
  const avatarImage = isTiffinHouse
    ? buildImageUrl(vendor?.profileImage)
    : buildImageUrl(vendor?.logo || vendor?.avatar || vendor?.profileImage);
  const coverImageKey = `cover:${coverImage}`;
  const avatarImageKey = `avatar:${avatarImage}`;
  const heroImage =
    coverImage && !failedImages[coverImageKey] ? coverImage : avatarImage;
  const heroImageKey = `cover:${heroImage}`;
  const showCoverImage = heroImage && !failedImages[heroImageKey];
  const showAvatarImage = avatarImage && !failedImages[avatarImageKey];
  const businessName =
    vendor?.businessName || (isTiffinHouse ? 'Tiffin House' : 'Restaurant');
  const galleryImages = useMemo(() => {
    if (isTiffinHouse) {
      return heroImage ? [{ uri: heroImage, altText: businessName }] : [];
    }

    const galleryUris = new Set();
    const savedImages = Array.isArray(vendor?.gallery)
      ? [...vendor.gallery]
          .filter(image => typeof image?.url === 'string' && image.url.trim())
          .sort((left, right) => {
            if (left.isCover !== right.isCover) return left.isCover ? -1 : 1;
            return (left.sortOrder || 0) - (right.sortOrder || 0);
          })
          .map(image => ({
            uri: buildImageUrl(image.url),
            altText: image.altText || businessName,
          }))
          .filter(image => {
            if (!image.uri || galleryUris.has(image.uri)) return false;
            galleryUris.add(image.uri);
            return true;
          })
      : [];
    const legacyCover = buildImageUrl(vendor?.coverImage || vendor?.image);
    if (legacyCover && !savedImages.some(image => image.uri === legacyCover)) {
      savedImages.unshift({ uri: legacyCover, altText: businessName });
    }
    if (!savedImages.length && heroImage) {
      savedImages.push({ uri: heroImage, altText: businessName });
    }
    return savedImages;
  }, [
    businessName,
    heroImage,
    isTiffinHouse,
    vendor?.coverImage,
    vendor?.gallery,
    vendor?.image,
  ]);
  useEffect(() => {
    activeGalleryIndexRef.current = 0;
    setActiveGalleryIndex(0);
    setFailedImages({});
    setLoadingImages({});
  }, [vendorId, galleryImages]);

  const galleryWidth = Math.max(screenWidth - 28, 1);
  const galleryHeight = Math.min(400, Math.max(280, galleryWidth * 0.78));
  useEffect(() => {
    galleryScrollRef.current?.scrollTo({
      x: activeGalleryIndexRef.current * galleryWidth,
      animated: false,
    });
    if (galleryViewerVisible) {
      viewerScrollRef.current?.scrollTo({
        x: activeGalleryIndexRef.current * screenWidth,
        animated: false,
      });
    }
  }, [galleryImages, galleryViewerVisible, galleryWidth, screenWidth]);
  const setGalleryIndex = useCallback(
    index => {
      const boundedIndex = Math.min(
        Math.max(index, 0),
        Math.max(galleryImages.length - 1, 0),
      );
      activeGalleryIndexRef.current = boundedIndex;
      setActiveGalleryIndex(boundedIndex);
    },
    [galleryImages.length],
  );

  const goToGalleryImage = useCallback(
    (index, animated = true) => {
      const boundedIndex = Math.min(
        Math.max(index, 0),
        Math.max(galleryImages.length - 1, 0),
      );
      setGalleryIndex(boundedIndex);
      if (galleryViewerVisible) {
        viewerScrollRef.current?.scrollTo({
          x: boundedIndex * screenWidth,
          animated,
        });
      } else {
        galleryScrollRef.current?.scrollTo({
          x: boundedIndex * galleryWidth,
          animated,
        });
      }
    },
    [
      galleryImages.length,
      galleryViewerVisible,
      galleryWidth,
      screenWidth,
      setGalleryIndex,
    ],
  );

  const pauseAutoSlide = useCallback(() => {
    if (autoSlideIntervalRef.current) {
      clearInterval(autoSlideIntervalRef.current);
      autoSlideIntervalRef.current = null;
    }
    setAutoSlidePaused(true);
    if (resumeAutoSlideTimeout.current) {
      clearTimeout(resumeAutoSlideTimeout.current);
    }
    resumeAutoSlideTimeout.current = setTimeout(() => {
      resumeAutoSlideTimeout.current = null;
      setAutoSlidePaused(false);
    }, GALLERY_RESUME_DELAY);
  }, []);

  useEffect(() => {
    if (
      !isFocused ||
      galleryViewerVisible ||
      autoSlidePaused ||
      galleryImages.length < 2
    ) {
      return undefined;
    }
    const interval = setInterval(() => {
      goToGalleryImage(
        (activeGalleryIndexRef.current + 1) % galleryImages.length,
      );
    }, GALLERY_AUTOPLAY_INTERVAL);
    autoSlideIntervalRef.current = interval;
    return () => {
      clearInterval(interval);
      if (autoSlideIntervalRef.current === interval) {
        autoSlideIntervalRef.current = null;
      }
    };
  }, [
    autoSlidePaused,
    galleryImages.length,
    galleryViewerVisible,
    goToGalleryImage,
    isFocused,
  ]);

  useEffect(() => {
    if (isFocused) return undefined;
    if (autoSlideIntervalRef.current) {
      clearInterval(autoSlideIntervalRef.current);
      autoSlideIntervalRef.current = null;
    }
    if (resumeAutoSlideTimeout.current) {
      clearTimeout(resumeAutoSlideTimeout.current);
      resumeAutoSlideTimeout.current = null;
    }
    setAutoSlidePaused(false);
    return undefined;
  }, [isFocused]);

  useEffect(
    () => () => {
      if (resumeAutoSlideTimeout.current) {
        clearTimeout(resumeAutoSlideTimeout.current);
      }
    },
    [],
  );

  const openGalleryViewer = useCallback(() => {
    pauseAutoSlide();
    setGalleryViewerVisible(true);
  }, [pauseAutoSlide]);

  const closeGalleryViewer = useCallback(() => {
    setGalleryViewerVisible(false);
    pauseAutoSlide();
  }, [pauseAutoSlide]);

  const resolveGalleryImageUri = useCallback(
    index => {
      const image = galleryImages[index];
      if (!image) return null;
      const imageKey = `gallery:${image.uri}`;
      if (failedImages[imageKey]) {
        if (
          index === 0 &&
          avatarImage &&
          avatarImage !== image.uri &&
          !failedImages[avatarImageKey]
        ) {
          return avatarImage;
        }
        return null;
      }
      return image.uri;
    },
    [avatarImage, avatarImageKey, failedImages, galleryImages],
  );
  const description =
    vendor?.description ||
    (isTiffinHouse
      ? 'View the meals currently available from this Tiffin House.'
      : 'Restaurant details are not available.');
  const addressString = formatAddress(vendor?.address);
  const parsedRating = Number(vendor?.rating);
  const rating =
    Number.isFinite(parsedRating) && parsedRating > 0 ? parsedRating : null;
  const phone = getPhoneNumber(vendor?.phone || vendor?.contactNumber);

  const categories = useMemo(
    () =>
      Array.isArray(vendor?.categories)
        ? vendor.categories.filter(
            category => category && typeof category === 'object',
          )
        : [],
    [vendor?.categories],
  );
  const visibleCategories = useMemo(
    () =>
      categories
        .map(category => ({
          ...category,
          id: category.id || category._id,
          itemCount:
            Number(category.itemCount) ||
            (Array.isArray(category.items) ? category.items.length : 0),
        }))
        .filter(
          category =>
            category.id &&
            category.name &&
            (category.itemCount > 0 ||
              (Array.isArray(category.items) && category.items.length > 0)),
        ),
    [categories],
  );
  const fetchCategoryPreview = useCallback(
    async (category, signal) => {
      const response = await getVendorItems(
        vendorId,
        {
          categoryId: String(category.id),
          page: 1,
          limit: DETAIL_MENU_PREVIEW_LIMIT,
        },
        { signal },
      );
      return Array.isArray(response?.data?.items) ? response.data.items : [];
    },
    [vendorId],
  );
  useEffect(() => {
    menuSectionController.current?.abort();
    if (!vendorId || !vendor || visibleCategories.length === 0) {
      setCategorySections({});
      setMenuSectionsLoading(false);
      return undefined;
    }

    if (isTiffinHouse) {
      setCategorySections(
        Object.fromEntries(
          visibleCategories.map(category => [
            String(category.id),
            {
              items: Array.isArray(category.items) ? category.items : [],
              loading: false,
              error: '',
            },
          ]),
        ),
      );
      setMenuSectionsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    menuSectionController.current = controller;
    setMenuSectionsLoading(true);
    setCategorySections(
      Object.fromEntries(
        visibleCategories.map(category => [
          String(category.id),
          { items: [], loading: true, error: '' },
        ]),
      ),
    );

    Promise.all(
      visibleCategories.map(async category => {
        const categoryId = String(category.id);
        try {
          const items = await fetchCategoryPreview(category, controller.signal);
          if (controller.signal.aborted) return;
          setCategorySections(previous => ({
            ...previous,
            [categoryId]: { items, loading: false, error: '' },
          }));
        } catch (error) {
          if (controller.signal.aborted) return;
          console.warn('Failed to load vendor menu category preview:', error);
          setCategorySections(previous => ({
            ...previous,
            [categoryId]: {
              items: [],
              loading: false,
              error: 'Could not load dishes for this category.',
            },
          }));
        }
      }),
    ).finally(() => {
      if (!controller.signal.aborted) setMenuSectionsLoading(false);
    });

    return () => controller.abort();
  }, [
    fetchCategoryPreview,
    isTiffinHouse,
    vendor,
    vendorId,
    visibleCategories,
  ]);
  const scrollToMenuCategory = useCallback(
    categoryId => {
      const targetOffset = getMenuCategoryScrollOffset(
        categoryId,
        sectionOffsets.current,
        12,
      );
      if (menuSectionsLoading || targetOffset === null) {
        pendingCategoryScroll.current = String(categoryId);
        return;
      }
      pendingCategoryScroll.current = null;
      mainScrollRef.current?.scrollTo({
        y: targetOffset,
        animated: true,
      });
    },
    [menuSectionsLoading],
  );
  const recordMenuSectionLayout = useCallback(
    (categoryId, event) => {
      const id = String(categoryId);
      sectionOffsets.current[id] = event.nativeEvent.layout.y;
      if (pendingCategoryScroll.current === id && !menuSectionsLoading) {
        scrollToMenuCategory(id);
      }
    },
    [menuSectionsLoading, scrollToMenuCategory],
  );
  useEffect(() => {
    if (pendingCategoryScroll.current && !menuSectionsLoading) {
      scrollToMenuCategory(pendingCategoryScroll.current);
    }
  }, [menuSectionsLoading, scrollToMenuCategory]);
  const handleMainScroll = useCallback(
    event => {
      const activeCategoryId = getActiveMenuCategoryId(
        visibleCategories,
        sectionOffsets.current,
        event.nativeEvent.contentOffset.y,
        160,
        {
          contentHeight: event.nativeEvent.contentSize.height,
          viewportHeight: event.nativeEvent.layoutMeasurement.height,
        },
      );
      if (activeCategoryId) {
        setSelectedCategoryId(current =>
          current === activeCategoryId ? current : activeCategoryId,
        );
      }
    },
    [visibleCategories],
  );
  const selectCategory = useCallback(
    categoryId => {
      const id = String(categoryId);
      setSelectedCategoryId(id);
      closeCategoryDrawer(() => scrollToMenuCategory(id));
    },
    [closeCategoryDrawer, scrollToMenuCategory],
  );
  const retryCategoryPreview = useCallback(
    async category => {
      const categoryId = String(category.id);
      setCategorySections(previous => ({
        ...previous,
        [categoryId]: {
          ...previous[categoryId],
          loading: true,
          error: '',
        },
      }));
      try {
        const items = await fetchCategoryPreview(
          category,
          menuSectionController.current?.signal,
        );
        setCategorySections(previous => ({
          ...previous,
          [categoryId]: { items, loading: false, error: '' },
        }));
      } catch (error) {
        if (menuSectionController.current?.signal.aborted) return;
        console.warn('Failed to retry vendor menu category preview:', error);
        setCategorySections(previous => ({
          ...previous,
          [categoryId]: {
            ...previous[categoryId],
            loading: false,
            error: 'Could not load dishes for this category.',
          },
        }));
      }
    },
    [fetchCategoryPreview],
  );
  const menuSections = useMemo(
    () =>
      visibleCategories.map(category => ({
        ...category,
        sectionData: categorySections[String(category.id)] || {
          items: [],
          loading: menuSectionsLoading,
          error: '',
        },
      })),
    [categorySections, menuSectionsLoading, visibleCategories],
  );
  const openCategoryDrawer = useCallback(() => {
    if (!visibleCategories.length) return;
    setCategoryDrawerVisible(true);
    drawerTranslateX.setValue(Math.max(320, screenWidth * 0.82));
    drawerOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(drawerTranslateX, {
        toValue: 0,
        tension: 70,
        friction: 10,
        useNativeDriver: true,
      }),
      Animated.timing(drawerOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [drawerOpacity, drawerTranslateX, screenWidth, visibleCategories.length]);
  const displayCategories =
    categories
      .map(category => category.name)
      .filter(Boolean)
      .join(' • ') ||
    (isTiffinHouse ? 'Home-style meals' : 'Menu details unavailable');
  const openingHours = isTiffinHouse
    ? formatMealTimings(vendor?.mealTimings) || 'Meal times not provided'
    : vendor?.openingHours || '';
  const reviewsCount = vendor?.reviewsCount || vendor?.totalRatings || 0;
  const isAcceptingOrders =
    vendor?.isOnline === true &&
    vendor?.isActive !== false &&
    vendor?.acceptingOrders !== false;
  const deliveryRoute = deliveryQuote?.pricing?.delivery?.vendors?.find(
    entry =>
      String(entry.vendorId) === String(vendorId) &&
      entry.vendorType === vendorType,
  );
  const distanceFormatted = deliveryRoute
    ? formatDistanceDetails(Number(deliveryRoute.distanceMeters))
    : deliveryQuoteLoading
      ? 'Calculating…'
      : deliveryQuoteError
        ? 'Unavailable'
        : null;
  const metrics = isTiffinHouse
    ? [
        distanceFormatted && {
          icon: 'navigate-outline',
          label: 'Actual delivery distance',
          value: distanceFormatted,
          loading: deliveryQuoteLoading,
        },
        {
          icon: 'restaurant-outline',
          label: 'Meals available',
          value: String(vendor?.availableMeals || 0),
        },
      ].filter(Boolean)
    : [
        distanceFormatted && {
          icon: 'navigate-outline',
          label: 'Actual delivery distance',
          value: distanceFormatted,
          loading: deliveryQuoteLoading,
        },
        vendor?.deliveryInfo && {
          icon: 'time-outline',
          label: 'Delivery',
          value: vendor.deliveryInfo,
        },
        vendor?.averageCostForTwo && {
          icon: 'wallet-outline',
          label: 'For two',
          value: `₹${vendor.averageCostForTwo}`,
        },
      ].filter(Boolean);

  const handleMenuItemPress = useCallback(
    item => {
      navigation.navigate('ItemDetail', {
        item: {
          ...item,
          vendorId,
          vendorType,
          vendorName: vendor?.businessName || businessName,
        },
        vendorId,
        vendorType,
      });
    },
    [businessName, navigation, vendor?.businessName, vendorId, vendorType],
  );

  const renderMenuPreviewItem = item => {
    const itemId = item.id || item._id;
    const cartItem = cartItems.find(
      entry =>
        getCartItemIdentity(entry) ===
        getCartItemIdentity({ id: itemId, vendorId, vendorType }),
    );
    const quantity = cartItem?.quantity || 0;
    const imageUri = getFoodItemImageUri(item);
    const isVeg = getFoodIsVegetarian(item);
    const menuCartItem = {
      ...item,
      id: itemId,
      vendorId,
      vendorType,
      vendorName: vendor?.businessName || businessName,
    };

    return (
      <View key={String(itemId)} style={styles.menuPreviewCard}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`View ${item.name}`}
          onPress={() => handleMenuItemPress(item)}
          style={({ pressed }) => [
            styles.menuPreviewImagePress,
            pressed && styles.cardPressed,
          ]}
        >
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={styles.menuPreviewImage}
              resizeMode="cover"
            />
          ) : (
            <View
              style={[styles.menuPreviewImage, styles.menuPreviewImageFallback]}
            >
              <Ionicons
                name="restaurant-outline"
                size={24}
                color={COLORS.primary}
              />
            </View>
          )}
          {isVeg !== null ? (
            <View style={styles.menuPreviewVegBadge}>
              <DietaryBadge isVeg={isVeg} size={11} />
            </View>
          ) : null}
        </Pressable>
        <View style={styles.menuPreviewDetails}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`View ${item.name}`}
            onPress={() => handleMenuItemPress(item)}
            style={styles.menuPreviewCopy}
          >
            <AppText numberOfLines={2} style={styles.menuPreviewName}>
              {item.name || 'Menu item'}
            </AppText>
            {item.description ? (
              <AppText numberOfLines={2} style={styles.menuPreviewDescription}>
                {item.description}
              </AppText>
            ) : null}
          </Pressable>
          <View style={styles.menuPreviewFooter}>
            <AppText style={styles.menuPreviewPrice}>
              ₹{Number(item.price) || 0}
            </AppText>
            <QuantityStepper
              quantity={quantity}
              onAdd={() => addToCart(menuCartItem)}
              onIncrease={() => addToCart(menuCartItem)}
              onDecrease={() =>
                quantity <= 1
                  ? removeFromCart(menuCartItem)
                  : decreaseCartItem(menuCartItem)
              }
              size="sm"
            />
          </View>
        </View>
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={COLORS.background}
        />
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconCircle}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>
          <AppText style={styles.headerBarTitle}>
            {isTiffinHouse ? 'Tiffin House' : 'Restaurant'}
          </AppText>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.loaderContainer}>
          <View style={styles.skeletonContent}>
            <View style={styles.skeletonHero} />
            <View style={styles.skeletonTitle} />
            <View style={styles.skeletonSubtitle} />
            <View style={styles.skeletonMetrics}>
              <View style={styles.skeletonMetric} />
              <View style={styles.skeletonMetric} />
              <View style={styles.skeletonMetric} />
            </View>
            <View style={styles.skeletonCard} />
          </View>
          <ActivityIndicator size="small" color={COLORS.primary} />
          <AppText style={styles.loadingText}>
            Loading {isTiffinHouse ? 'Tiffin House' : 'restaurant'} details...
          </AppText>
        </View>
      </SafeAreaView>
    );
  }

  if (!vendor) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={COLORS.background}
        />
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.iconCircle}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.title} />
          </TouchableOpacity>
          <AppText style={styles.headerBarTitle}>
            {isTiffinHouse ? 'Tiffin House' : 'Restaurant'}
          </AppText>
          <View style={{ width: 40 }} />
        </View>
        <EmptyState
          icon="restaurant-outline"
          title={
            detailError.includes('no longer available')
              ? `${isTiffinHouse ? 'Tiffin House' : 'Restaurant'} not found`
              : `Unable to load ${
                  isTiffinHouse ? 'Tiffin House' : 'restaurant'
                }`
          }
          subtitle={
            detailError ||
            'This place might be temporarily unavailable or closed.'
          }
          actionLabel={vendorId ? 'Try Again' : 'Go Back'}
          onAction={() => (vendorId ? fetchVendor(true) : navigation.goBack())}
        />
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar
        barStyle="light-content"
        translucent
        backgroundColor="transparent"
      />

      <ScrollView
        ref={mainScrollRef}
        style={styles.scrollView}
        showsVerticalScrollIndicator={false}
        onScroll={handleMainScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          vendor.tableBookingEnabled || vendor.eventBookingEnabled
            ? styles.scrollContentWithBooking
            : styles.scrollContent,
          cartItems.length
            ? {
                paddingBottom:
                  (vendor.tableBookingEnabled || vendor.eventBookingEnabled
                    ? 220
                    : 150) + 100,
              }
            : null,
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[COLORS.primary]}
            tintColor={COLORS.primary}
          />
        }
      >
        {/* Hero Cover Image */}
        <View
          style={[
            styles.heroSection,
            { width: galleryWidth, height: galleryHeight },
          ]}
        >
          <View style={styles.galleryClip}>
            {galleryImages.length ? (
              <ScrollView
                ref={galleryScrollRef}
                horizontal
                pagingEnabled
                nestedScrollEnabled
                directionalLockEnabled
                showsHorizontalScrollIndicator={false}
                scrollEnabled={galleryImages.length > 1}
                style={StyleSheet.absoluteFillObject}
                onScrollBeginDrag={pauseAutoSlide}
                onMomentumScrollEnd={event => {
                  const nextIndex = Math.round(
                    event.nativeEvent.contentOffset.x / galleryWidth,
                  );
                  setGalleryIndex(nextIndex);
                }}
              >
                {galleryImages.map((image, index) => {
                  const imageKey = `gallery:${image.uri}`;
                  const imageUri = resolveGalleryImageUri(index);
                  const imageSourceKey =
                    imageUri === image.uri ? imageKey : avatarImageKey;
                  return (
                    <View
                      key={`${image.uri}-${index}`}
                      style={[
                        styles.gallerySlide,
                        { width: galleryWidth, height: galleryHeight },
                      ]}
                    >
                      {!imageUri ? (
                        <View
                          style={[
                            StyleSheet.absoluteFillObject,
                            styles.heroPlaceholder,
                          ]}
                        >
                          <Ionicons
                            name={
                              isTiffinHouse
                                ? 'home-outline'
                                : 'restaurant-outline'
                            }
                            size={48}
                            color={COLORS.primaryDark}
                          />
                        </View>
                      ) : (
                        <>
                          <TouchableOpacity
                            accessibilityRole="button"
                            accessibilityLabel={`Open ${
                              image.altText
                            } gallery image ${index + 1} fullscreen`}
                            activeOpacity={1}
                            onPress={() => {
                              setGalleryIndex(index);
                              openGalleryViewer();
                            }}
                            style={StyleSheet.absoluteFillObject}
                          >
                            <Image
                              source={{ uri: imageUri }}
                              style={styles.heroImage}
                              resizeMode="cover"
                              fadeDuration={180}
                              accessibilityLabel={image.altText}
                              onLoad={() =>
                                setLoadingImages(previous => ({
                                  ...previous,
                                  [imageSourceKey]: false,
                                }))
                              }
                              onError={() => {
                                setLoadingImages(previous => ({
                                  ...previous,
                                  [imageSourceKey]: false,
                                }));
                                setFailedImages(previous => ({
                                  ...previous,
                                  [imageSourceKey]: true,
                                }));
                              }}
                            />
                          </TouchableOpacity>
                          {loadingImages[imageSourceKey] !== false ? (
                            <View
                              pointerEvents="none"
                              style={styles.imageLoadingOverlay}
                            >
                              <ActivityIndicator
                                color={COLORS.primary}
                                size="small"
                              />
                            </View>
                          ) : null}
                        </>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            ) : showCoverImage ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={`Open ${businessName} image fullscreen`}
                activeOpacity={1}
                onPress={openGalleryViewer}
                style={StyleSheet.absoluteFillObject}
              >
                <Image
                  source={{ uri: heroImage }}
                  style={styles.heroImage}
                  resizeMode="cover"
                  onError={() =>
                    setFailedImages(previous => ({
                      ...previous,
                      [heroImageKey]: true,
                    }))
                  }
                />
              </TouchableOpacity>
            ) : (
              <View
                style={[StyleSheet.absoluteFillObject, styles.heroPlaceholder]}
              >
                <Ionicons
                  name={isTiffinHouse ? 'home-outline' : 'restaurant-outline'}
                  size={54}
                  color={COLORS.primaryDark}
                />
              </View>
            )}
            <LinearGradient
              pointerEvents="none"
              colors={[
                'rgba(0,0,0,0.55)',
                'rgba(0,0,0,0.05)',
                'rgba(0,0,0,0.85)',
              ]}
              locations={[0, 0.45, 1]}
              style={styles.heroGradient}
            />
          </View>
          {galleryImages.length ? (
            <View style={styles.galleryControls}>
              {galleryImages.length > 1 ? (
                <View style={styles.galleryPagination}>
                  {galleryImages.map((image, index) => (
                    <TouchableOpacity
                      key={`${image.uri}-dot`}
                      accessibilityRole="button"
                      accessibilityLabel={`Show photo ${index + 1} of ${
                        galleryImages.length
                      }`}
                      accessibilityState={{
                        selected: index === activeGalleryIndex,
                      }}
                      onPress={() => {
                        pauseAutoSlide();
                        goToGalleryImage(index);
                      }}
                      style={styles.galleryDotTouchTarget}
                    >
                      <View
                        style={[
                          styles.galleryDot,
                          index === activeGalleryIndex &&
                            styles.galleryDotActive,
                        ]}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              ) : (
                <View />
              )}
              <View
                style={styles.galleryCounter}
                accessibilityLabel={`Photo ${activeGalleryIndex + 1} of ${
                  galleryImages.length
                }`}
              >
                <Ionicons name="images-outline" size={13} color="#FFFFFF" />
                <AppText style={styles.galleryCounterText}>
                  {activeGalleryIndex + 1} / {galleryImages.length}
                </AppText>
              </View>
            </View>
          ) : null}
          {galleryImages.length > 1 ? (
            <>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Previous gallery image"
                onPress={() => {
                  pauseAutoSlide();
                  goToGalleryImage(
                    (activeGalleryIndex - 1 + galleryImages.length) %
                      galleryImages.length,
                  );
                }}
                style={[styles.galleryArrow, styles.galleryArrowLeft]}
                activeOpacity={0.8}
              >
                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Next gallery image"
                onPress={() => {
                  pauseAutoSlide();
                  goToGalleryImage(
                    (activeGalleryIndex + 1) % galleryImages.length,
                  );
                }}
                style={[styles.galleryArrow, styles.galleryArrowRight]}
                activeOpacity={0.8}
              >
                <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </>
          ) : null}

          {/* Top Floating Action Buttons */}
          <View style={[styles.floatingHeader, { top: insets.top + 8 }]}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.glassBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.headerRightActions}>
              <HeartButton
                isFav={isLiked}
                variant="overlay"
                size={20}
                buttonSize={40}
                accessibilityLabel={
                  isLiked
                    ? 'Remove restaurant from favorites'
                    : 'Save restaurant to favorites'
                }
                onPress={() => {
                  if (favouriteVendor) toggleFavourite(favouriteVendor);
                }}
              />
              <TouchableOpacity
                onPress={handleShare}
                style={styles.glassBtn}
                activeOpacity={0.8}
              >
                <Ionicons
                  name="share-social-outline"
                  size={20}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Status Badge */}
          <View
            style={[
              styles.statusPill,
              !isAcceptingOrders && styles.statusPillClosed,
              { top: insets.top + 56 },
            ]}
          >
            <View
              style={[
                styles.liveDot,
                !isAcceptingOrders && styles.liveDotClosed,
              ]}
            />
            <AppText style={styles.statusPillText}>
              {isAcceptingOrders ? 'Accepting orders' : 'Currently unavailable'}
            </AppText>
          </View>

          {/* Overlapping Brand Avatar */}
          <View style={styles.avatarContainer}>
            {showAvatarImage ? (
              <Image
                source={{ uri: avatarImage }}
                style={styles.avatarImage}
                onError={() =>
                  setFailedImages(previous => ({
                    ...previous,
                    [avatarImageKey]: true,
                  }))
                }
              />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Ionicons
                  name={isTiffinHouse ? 'home-outline' : 'restaurant-outline'}
                  size={28}
                  color={COLORS.muted}
                />
              </View>
            )}
          </View>
        </View>

        {/* Main Info Card */}
        <View style={styles.infoContainer}>
          <View style={styles.titleRow}>
            <View style={styles.titleCol}>
              <AppText style={styles.businessName}>{businessName}</AppText>
              <AppText style={styles.cuisinesText}>{displayCategories}</AppText>
            </View>
            {rating ? (
              <RatingBadge
                rating={rating}
                reviewsCount={reviewsCount}
                size="md"
              />
            ) : null}
          </View>

          {/* Key Metrics Chips */}
          {metrics.length > 0 ? (
            <View style={styles.metricsRow}>
              {metrics.map(metric => (
                <View key={metric.label} style={styles.metricItem}>
                  <View style={styles.metricIconWrap}>
                    <Ionicons
                      name={metric.icon}
                      size={15}
                      color={COLORS.primary}
                    />
                  </View>
                  {metric.loading ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <AppText style={styles.metricValue}>{metric.value}</AppText>
                  )}
                  <AppText style={styles.metricLabel}>{metric.label}</AppText>
                </View>
              ))}
            </View>
          ) : null}
          {deliveryQuoteError &&
          selectedAddress &&
          vendorCartItems.length ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppText style={[styles.metricLabel, { color: COLORS.danger }]}>
                {deliveryQuoteError}
              </AppText>
              <Pressable onPress={retryDeliveryQuote} accessibilityRole="button">
                <AppText style={[styles.metricLabel, { color: COLORS.primary }]}>
                  Retry
                </AppText>
              </Pressable>
            </View>
          ) : null}

          {/* Address & Phone Actions */}
          <View style={styles.contactCard}>
            <View style={styles.contactRow}>
              <View style={styles.contactIconWrap}>
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={COLORS.primary}
                />
              </View>
              <AppText style={styles.contactAddress} numberOfLines={2}>
                {addressString}
              </AppText>
            </View>

            {phone && (
              <TouchableOpacity
                style={styles.callPill}
                onPress={() => Linking.openURL(`tel:${phone}`)}
                activeOpacity={0.8}
              >
                <Ionicons name="call" size={14} color={COLORS.primary} />
                <AppText style={styles.callPillText}>Call Restaurant</AppText>
              </TouchableOpacity>
            )}
          </View>

          {/* Description & Operating Hours */}
          <View style={styles.detailsCard}>
            <AppText style={styles.sectionHeading}>About this place</AppText>
            <AppText style={styles.descriptionText}>{description}</AppText>

            <View style={styles.hoursRow}>
              <View style={styles.hoursIconWrap}>
                <Ionicons name="time" size={14} color={COLORS.primary} />
              </View>
              <AppText style={styles.hoursText}>
                {isTiffinHouse ? 'Meal times' : 'Hours'}
                {openingHours ? `: ${openingHours}` : ': Not provided'}
              </AppText>
            </View>
          </View>
        </View>

        {menuSections.length ? (
          <View style={styles.menuSectionsIntro}>
            <AppText style={styles.menuSectionsEyebrow}>
              {isTiffinHouse ? 'MADE FRESH' : 'FROM THE MENU'}
            </AppText>
            <AppText style={styles.menuSectionsTitle}>
              {isTiffinHouse ? 'Available meals' : 'Explore the menu'}
            </AppText>
            <AppText style={styles.menuSectionsSubtitle}>
              {isTiffinHouse
                ? 'Choose from the meals currently offered by this house.'
                : 'Browse dishes by category. Tap any dish for details.'}
            </AppText>
          </View>
        ) : null}
        {menuSections.map(category => {
          const categoryId = String(category.id);
          const {
            items,
            loading: sectionLoading,
            error,
          } = category.sectionData;
          const totalCount =
            category.itemCount ??
            (Array.isArray(category.items)
              ? category.items.length
              : items.length);

          return (
            <View
              key={categoryId}
              style={styles.menuCategorySection}
              onLayout={event => recordMenuSectionLayout(categoryId, event)}
            >
              <View style={styles.menuCategoryHeadingRow}>
                <View style={styles.menuCategoryHeadingCopy}>
                  <AppText style={styles.menuCategoryTitle}>
                    {category.name}
                  </AppText>
                  <AppText style={styles.menuCategoryCount}>
                    {totalCount} {totalCount === 1 ? 'item' : 'items'}
                  </AppText>
                </View>
                <View style={styles.menuCategoryIcon}>
                  <Ionicons
                    name="restaurant-outline"
                    size={17}
                    color={COLORS.primary}
                  />
                </View>
              </View>

              {sectionLoading ? (
                <View style={styles.menuPreviewLoading}>
                  <ActivityIndicator size="small" color={COLORS.primary} />
                  <AppText style={styles.menuPreviewStatus}>
                    Loading dishes...
                  </AppText>
                </View>
              ) : error ? (
                <View style={styles.menuPreviewEmpty}>
                  <AppText style={styles.menuPreviewStatus}>{error}</AppText>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => retryCategoryPreview(category)}
                    style={styles.menuRetryButton}
                  >
                    <AppText style={styles.menuRetryButtonText}>Retry</AppText>
                  </Pressable>
                </View>
              ) : items.length ? (
                <View style={styles.menuPreviewList}>
                  {items.map(renderMenuPreviewItem)}
                </View>
              ) : (
                <View style={styles.menuPreviewEmpty}>
                  <AppText style={styles.menuPreviewStatus}>
                    {isTiffinHouse
                      ? 'No available meals in this category.'
                      : 'No dishes are currently listed in this category.'}
                  </AppText>
                </View>
              )}

              {!isTiffinHouse && Number(category.itemCount) > items.length ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => handleVisitMenu(category.id)}
                  style={styles.menuViewAllButton}
                >
                  <AppText style={styles.menuViewAllText}>
                    View all {category.itemCount} dishes
                  </AppText>
                  <Ionicons
                    name="arrow-forward"
                    size={15}
                    color={COLORS.primary}
                  />
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      {/* Floating Bottom Menu Bar */}
      <View
        style={[
          styles.stickyBottomBar,
          { paddingBottom: Math.max(insets.bottom, 12) },
        ]}
      >
        {visibleCategories.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open menu categories"
            onPress={openCategoryDrawer}
            style={styles.stickyCategoriesAction}
          >
            <View style={styles.stickyCategoriesIcon}>
              <Ionicons name="grid-outline" size={18} color={COLORS.primary} />
            </View>
            <View style={styles.stickyCategoriesCopy}>
              <AppText style={styles.stickyCategoriesTitle}>Categories</AppText>
              <AppText
                numberOfLines={1}
                style={styles.stickyCategoriesSubtitle}
              >
                {visibleCategories.find(
                  category =>
                    String(category.id) === String(selectedCategoryId),
                )?.name || 'Browse menu sections'}
              </AppText>
            </View>
            <View style={styles.stickyCategoriesCountWrap}>
              <AppText style={styles.stickyCategoriesCount}>
                {visibleCategories.length}
              </AppText>
            </View>
            <Ionicons name="chevron-down" size={18} color={COLORS.muted} />
          </Pressable>
        ) : null}
        {vendor.tableBookingEnabled ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('TableBooking', {
                vendorId,
                vendorName: businessName,
              })
            }
            style={styles.reservationButton}
            activeOpacity={0.82}
          >
            <Ionicons
              name="calendar-outline"
              size={17}
              color={COLORS.primary}
            />
            <AppText style={styles.reservationButtonText}>
              Reserve a table
            </AppText>
          </TouchableOpacity>
        ) : null}
        {vendor.eventBookingEnabled ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('EventBooking', {
                vendorId,
                vendorName: businessName,
              })
            }
            style={styles.reservationButton}
            activeOpacity={0.82}
          >
            <Ionicons
              name="sparkles-outline"
              size={17}
              color={COLORS.primary}
            />
            <AppText style={styles.reservationButtonText}>
              Plan an event
            </AppText>
          </TouchableOpacity>
        ) : null}
        {vendor.businessType === 'hotel' ? (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() =>
              navigation.navigate('RoomReservation', {
                vendorId,
                vendorName: businessName,
              })
            }
            style={styles.reservationButton}
            activeOpacity={0.82}
          >
            <Ionicons name="bed-outline" size={17} color={COLORS.primary} />
            <AppText style={styles.reservationButtonText}>Book a room</AppText>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={styles.fullMenuButton}
          onPress={() => handleVisitMenu()}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={COLORS.primaryGradient || [COLORS.primary, '#E04A1A']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.gradientBtn}
          >
            <View style={styles.menuBtnContent}>
              <Ionicons name="book-outline" size={20} color="#FFFFFF" />
              <AppText style={styles.menuBtnText}>
                {isTiffinHouse ? 'View Available Meals' : 'Explore Full Menu'}
              </AppText>
            </View>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>
      </View>

      <Modal
        visible={categoryDrawerVisible}
        transparent
        statusBarTranslucent
        animationType="none"
        onRequestClose={closeCategoryDrawer}
      >
        <View style={styles.categoryDrawerBackdrop}>
          <Animated.View
            style={[
              StyleSheet.absoluteFillObject,
              {
                backgroundColor: 'rgba(15,23,42,0.5)',
                opacity: drawerOpacity,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu categories"
              style={StyleSheet.absoluteFillObject}
              onPress={closeCategoryDrawer}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.categoryDrawer,
              {
                width: Math.min(360, Math.max(280, screenWidth * 0.82)),
                paddingTop: insets.top + 12,
                paddingBottom: Math.max(insets.bottom, 12),
                transform: [{ translateX: drawerTranslateX }],
              },
            ]}
          >
            <View style={styles.categoryDrawerHeader}>
              <View style={styles.categoryDrawerHeading}>
                <AppText style={styles.categoryDrawerTitle}>
                  Menu Categories
                </AppText>
                <AppText style={styles.categoryDrawerCount}>
                  {visibleCategories.length}{' '}
                  {visibleCategories.length === 1 ? 'category' : 'categories'}
                </AppText>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close menu categories"
                onPress={closeCategoryDrawer}
                style={styles.categoryDrawerClose}
              >
                <Ionicons name="close" size={21} color={COLORS.title} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.categoryDrawerList}
            >
              {visibleCategories.map(category => {
                const categoryId = String(category.id);
                const isActive = String(selectedCategoryId) === categoryId;
                const iconPath =
                  category.icon?.image ||
                  category.image ||
                  (typeof category.icon === 'string' &&
                  /^(https?:\/\/|\/|uploads\/|images\/)/i.test(category.icon)
                    ? category.icon
                    : null);
                const categoryImage = buildImageUrl(iconPath);

                return (
                  <Pressable
                    key={categoryId}
                    accessibilityRole="button"
                    accessibilityLabel={`Show ${category.name}`}
                    onPress={() => selectCategory(categoryId)}
                    style={({ pressed }) => [
                      styles.categoryDrawerItem,
                      isActive && styles.categoryDrawerItemActive,
                      pressed && styles.categoryDrawerItemPressed,
                    ]}
                  >
                    <View
                      style={[
                        styles.categoryDrawerIcon,
                        isActive && styles.categoryDrawerIconActive,
                      ]}
                    >
                      {categoryImage ? (
                        <Image
                          source={{ uri: categoryImage }}
                          style={styles.categoryDrawerIconImage}
                        />
                      ) : (
                        <Ionicons
                          name="restaurant-outline"
                          size={20}
                          color={isActive ? '#FFFFFF' : COLORS.primary}
                        />
                      )}
                    </View>
                    <View style={styles.categoryDrawerCopy}>
                      <AppText
                        numberOfLines={2}
                        style={[
                          styles.categoryDrawerItemName,
                          isActive && styles.categoryDrawerItemNameActive,
                        ]}
                      >
                        {category.name}
                      </AppText>
                      <AppText style={styles.categoryDrawerItemCount}>
                        {category.itemCount}{' '}
                        {category.itemCount === 1 ? 'item' : 'items'}
                      </AppText>
                    </View>
                    {isActive ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={22}
                        color={COLORS.primary}
                      />
                    ) : (
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={COLORS.subtle}
                      />
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>
          </Animated.View>
        </View>
      </Modal>

      <FloatingCartBar bottomOffset={VENDOR_DETAIL_CART_BOTTOM_OFFSET} />

      <Modal
        visible={galleryViewerVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeGalleryViewer}
        onShow={() =>
          viewerScrollRef.current?.scrollTo({
            x: activeGalleryIndexRef.current * screenWidth,
            animated: false,
          })
        }
      >
        <View style={styles.viewerRoot}>
          <StatusBar
            barStyle="light-content"
            translucent
            backgroundColor="transparent"
          />
          {galleryImages.length ? (
            <ScrollView
              ref={viewerScrollRef}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              scrollEnabled={galleryImages.length > 1}
              onScrollBeginDrag={pauseAutoSlide}
              onMomentumScrollEnd={event => {
                const nextIndex = Math.round(
                  event.nativeEvent.contentOffset.x / screenWidth,
                );
                setGalleryIndex(nextIndex);
                galleryScrollRef.current?.scrollTo({
                  x: nextIndex * galleryWidth,
                  animated: false,
                });
              }}
              style={styles.viewerScroll}
            >
              {galleryImages.map((image, index) => {
                const imageKey = `gallery:${image.uri}`;
                const imageUri = resolveGalleryImageUri(index);
                const imageSourceKey =
                  imageUri === image.uri ? imageKey : avatarImageKey;
                return (
                  <View
                    key={`viewer-${image.uri}-${index}`}
                    style={[
                      styles.viewerSlide,
                      { width: screenWidth, height: screenHeight },
                    ]}
                  >
                    {imageUri ? (
                      <>
                        <Image
                          source={{ uri: imageUri }}
                          style={styles.viewerImage}
                          resizeMode="contain"
                          accessibilityLabel={image.altText}
                          onLoad={() =>
                            setLoadingImages(previous => ({
                              ...previous,
                              [imageSourceKey]: false,
                            }))
                          }
                          onError={() => {
                            setLoadingImages(previous => ({
                              ...previous,
                              [imageSourceKey]: false,
                            }));
                            setFailedImages(previous => ({
                              ...previous,
                              [imageSourceKey]: true,
                            }));
                          }}
                        />
                        {loadingImages[imageSourceKey] !== false ? (
                          <ActivityIndicator
                            pointerEvents="none"
                            color="#FFFFFF"
                            style={styles.viewerLoading}
                          />
                        ) : null}
                      </>
                    ) : (
                      <View style={styles.viewerPlaceholder}>
                        <Ionicons
                          name={
                            isTiffinHouse
                              ? 'home-outline'
                              : 'restaurant-outline'
                          }
                          size={48}
                          color="#FFFFFF"
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          ) : null}
          <View style={[styles.viewerHeader, { paddingTop: insets.top + 10 }]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Close gallery"
              onPress={closeGalleryViewer}
              style={styles.viewerCloseButton}
              activeOpacity={0.8}
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
            <View style={styles.viewerCounter}>
              <AppText style={styles.viewerCounterText}>
                {activeGalleryIndex + 1} / {galleryImages.length}
              </AppText>
            </View>
          </View>
          {galleryImages.length > 1 ? (
            <>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Previous full-screen image"
                onPress={() => {
                  pauseAutoSlide();
                  goToGalleryImage(
                    (activeGalleryIndex - 1 + galleryImages.length) %
                      galleryImages.length,
                  );
                }}
                style={[styles.viewerArrow, styles.viewerArrowLeft]}
                activeOpacity={0.8}
              >
                <Ionicons name="chevron-back" size={26} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Next full-screen image"
                onPress={() => {
                  pauseAutoSlide();
                  goToGalleryImage(
                    (activeGalleryIndex + 1) % galleryImages.length,
                  );
                }}
                style={[styles.viewerArrow, styles.viewerArrowRight]}
                activeOpacity={0.8}
              >
                <Ionicons name="chevron-forward" size={26} color="#FFFFFF" />
              </TouchableOpacity>
            </>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (COLORS, isDark) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    safeArea: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    headerBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
      backgroundColor: COLORS.surface,
    },
    iconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.surfaceSubtle,
    },
    headerBarTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: COLORS.title,
      letterSpacing: -0.2,
    },
    loaderContainer: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    skeletonContent: {
      width: '100%',
      maxWidth: 520,
      marginBottom: 22,
      gap: 12,
    },
    skeletonHero: {
      height: 230,
      borderRadius: 28,
      backgroundColor: COLORS.surfaceSubtle,
    },
    skeletonTitle: {
      width: '68%',
      height: 22,
      marginTop: 10,
      borderRadius: 8,
      backgroundColor: COLORS.surfaceSubtle,
    },
    skeletonSubtitle: {
      width: '46%',
      height: 14,
      borderRadius: 7,
      backgroundColor: COLORS.surfaceSubtle,
    },
    skeletonMetrics: {
      flexDirection: 'row',
      gap: 10,
      marginTop: 8,
    },
    skeletonMetric: {
      flex: 1,
      height: 68,
      borderRadius: 16,
      backgroundColor: COLORS.surfaceSubtle,
    },
    skeletonCard: {
      height: 92,
      marginTop: 4,
      borderRadius: 20,
      backgroundColor: COLORS.surfaceSubtle,
    },
    loadingText: {
      marginTop: 12,
      fontSize: 14,
      color: COLORS.muted,
      fontWeight: '500',
    },
    scrollView: {
      flex: 1,
    },
    scrollContent: {
      backgroundColor: COLORS.background,
      paddingBottom: 150,
    },
    scrollContentWithBooking: {
      backgroundColor: COLORS.background,
      paddingBottom: 220,
    },
    // Hero
    heroSection: {
      position: 'relative',
      alignSelf: 'center',
      marginTop: 8,
      backgroundColor: COLORS.surfaceSubtle,
    },
    galleryClip: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: COLORS.surfaceSubtle,
    },
    heroImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    gallerySlide: {
      height: '100%',
      backgroundColor: COLORS.surfaceSubtle,
    },
    heroPlaceholder: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    imageLoadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.12)',
    },
    heroGradient: {
      ...StyleSheet.absoluteFillObject,
    },
    galleryControls: {
      position: 'absolute',
      bottom: 14,
      left: 14,
      right: 14,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    galleryPagination: {
      flexDirection: 'row',
      alignItems: 'center',
      maxWidth: '60%',
      paddingHorizontal: 7,
      borderRadius: 18,
      backgroundColor: 'rgba(0,0,0,0.42)',
    },
    galleryDotTouchTarget: {
      minWidth: 26,
      height: 30,
      alignItems: 'center',
      justifyContent: 'center',
    },
    galleryDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    galleryDotActive: {
      width: 16,
      backgroundColor: '#FFFFFF',
    },
    galleryCounter: {
      minHeight: 34,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 11,
      borderRadius: 18,
      backgroundColor: 'rgba(0,0,0,0.52)',
    },
    galleryCounterText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    galleryArrow: {
      position: 'absolute',
      top: '50%',
      width: 42,
      height: 42,
      marginTop: -21,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.42)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.22)',
    },
    galleryArrowLeft: {
      left: 10,
    },
    galleryArrowRight: {
      right: 10,
    },
    floatingHeader: {
      position: 'absolute',
      left: 16,
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    headerRightActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    glassBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: 'rgba(0,0,0,0.48)',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.14)',
    },
    viewerRoot: {
      flex: 1,
      backgroundColor: '#050505',
    },
    viewerScroll: {
      flex: 1,
    },
    viewerSlide: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: '#050505',
    },
    viewerImage: {
      width: '100%',
      height: '100%',
    },
    viewerLoading: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
    },
    viewerPlaceholder: {
      flex: 1,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    viewerHeader: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      zIndex: 2,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
    },
    viewerCloseButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(35,35,35,0.72)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.2)',
    },
    viewerCounter: {
      minWidth: 62,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 12,
      backgroundColor: 'rgba(35,35,35,0.72)',
    },
    viewerCounterText: {
      color: '#FFFFFF',
      fontSize: 13,
      fontWeight: '800',
      fontVariant: ['tabular-nums'],
    },
    viewerArrow: {
      position: 'absolute',
      top: '50%',
      width: 48,
      height: 48,
      marginTop: -24,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(35,35,35,0.62)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.18)',
    },
    viewerArrowLeft: {
      left: 16,
    },
    viewerArrowRight: {
      right: 16,
    },
    statusPill: {
      position: 'absolute',
      right: 16,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: 'rgba(22, 101, 52, 0.94)',
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.18)',
    },
    statusPillClosed: {
      backgroundColor: 'rgba(55, 65, 81, 0.94)',
    },
    liveDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: '#4ADE80',
    },
    liveDotClosed: {
      backgroundColor: '#FBBF24',
    },
    statusPillText: {
      color: '#FFFFFF',
      fontSize: 11,
      fontWeight: '800',
      letterSpacing: 0.1,
    },
    avatarContainer: {
      position: 'absolute',
      bottom: -30,
      left: 20,
      width: 72,
      height: 72,
      borderRadius: 22,
      borderWidth: 4,
      borderColor: COLORS.surface,
      overflow: 'hidden',
      backgroundColor: COLORS.surface,
      elevation: 8,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.22,
      shadowRadius: 8,
    },
    avatarImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    avatarPlaceholder: {
      width: '100%',
      height: '100%',
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Info Container
    infoContainer: {
      marginTop: 44,
      paddingHorizontal: 16,
      gap: 14,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 12,
      padding: 18,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface,
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: isDark ? 0.16 : 0.05,
      shadowRadius: 12,
      elevation: 3,
    },
    titleCol: {
      flex: 1,
    },
    businessName: {
      fontSize: 26,
      fontWeight: '900',
      color: COLORS.title,
      letterSpacing: -0.5,
      lineHeight: 32,
    },
    cuisinesText: {
      fontSize: 13,
      color: COLORS.muted,
      marginTop: 5,
      fontWeight: '600',
      letterSpacing: 0.1,
    },
    // Metrics
    metricsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: COLORS.border,
      paddingVertical: 16,
      paddingHorizontal: 8,
      gap: 6,
    },
    metricItem: {
      alignItems: 'center',
      gap: 4,
      flex: 1,
    },
    metricIconWrap: {
      width: 34,
      height: 34,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    metricValue: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.title,
      marginTop: 2,
    },
    metricLabel: {
      fontSize: 10,
      color: COLORS.muted,
      fontWeight: '600',
      letterSpacing: 0.2,
    },
    metricDivider: {
      width: 1,
      height: 28,
      backgroundColor: COLORS.borderLight,
    },
    // Contact & Address
    contactCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      padding: 16,
      gap: 14,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    contactRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    contactIconWrap: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: COLORS.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
    },
    contactAddress: {
      flex: 1,
      fontSize: 13,
      color: COLORS.text,
      lineHeight: 19,
      fontWeight: '500',
    },
    callPill: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      paddingVertical: 11,
      borderRadius: 16,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.primaryBorder,
    },
    callPillText: {
      fontSize: 13,
      fontWeight: '800',
      color: COLORS.primary,
      letterSpacing: 0.1,
    },
    // Details
    detailsCard: {
      backgroundColor: COLORS.surface,
      borderRadius: 22,
      padding: 18,
      gap: 12,
      borderWidth: 1,
      borderColor: COLORS.border,
    },
    menuSectionsIntro: {
      gap: 5,
      paddingHorizontal: 18,
      paddingTop: 30,
      paddingBottom: 16,
    },
    menuSectionsEyebrow: {
      color: COLORS.primary,
      fontSize: 10,
      fontWeight: '900',
      letterSpacing: 1.4,
    },
    menuSectionsTitle: {
      color: COLORS.title,
      fontSize: 24,
      fontWeight: '900',
      letterSpacing: -0.4,
    },
    menuSectionsSubtitle: {
      color: COLORS.muted,
      fontSize: 13,
      lineHeight: 19,
      fontWeight: '500',
    },
    menuCategorySection: {
      marginHorizontal: 16,
      marginBottom: 18,
      padding: 14,
      gap: 12,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface,
    },
    stickyCategoriesAction: {
      minHeight: 50,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 10,
      paddingHorizontal: 12,
      borderRadius: 16,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.primaryBorder,
    },
    stickyCategoriesIcon: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      backgroundColor: COLORS.surface,
    },
    stickyCategoriesCopy: {
      flex: 1,
      gap: 2,
    },
    stickyCategoriesTitle: {
      color: COLORS.title,
      fontSize: 12,
      fontWeight: '900',
      letterSpacing: 0.1,
    },
    stickyCategoriesSubtitle: {
      color: COLORS.muted,
      fontSize: 11,
      fontWeight: '600',
    },
    stickyCategoriesCountWrap: {
      minWidth: 26,
      height: 26,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 13,
      backgroundColor: COLORS.surface,
    },
    stickyCategoriesCount: {
      color: COLORS.primary,
      fontSize: 11,
      fontWeight: '900',
    },
    menuCategoryHeadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    menuCategoryHeadingCopy: {
      flex: 1,
      gap: 3,
    },
    menuCategoryTitle: {
      color: COLORS.title,
      fontSize: 17,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    menuCategoryCount: {
      color: COLORS.muted,
      fontSize: 11,
      fontWeight: '700',
      letterSpacing: 0.1,
    },
    menuCategoryIcon: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 12,
      backgroundColor: COLORS.primaryLight,
    },
    menuPreviewList: {
      gap: 10,
    },
    menuPreviewCard: {
      minHeight: 104,
      flexDirection: 'row',
      gap: 12,
      padding: 10,
      borderRadius: 18,
      backgroundColor: COLORS.background,
      borderWidth: 1,
      borderColor: COLORS.borderLight,
    },
    menuPreviewImagePress: {
      width: 86,
      height: 86,
      overflow: 'hidden',
      borderRadius: 15,
      alignSelf: 'center',
      position: 'relative',
    },
    menuPreviewImage: {
      width: '100%',
      height: '100%',
      backgroundColor: COLORS.surfaceSubtle,
    },
    menuPreviewImageFallback: {
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    menuPreviewVegBadge: {
      position: 'absolute',
      top: 5,
      left: 5,
      width: 20,
      height: 20,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.92)',
    },
    menuPreviewDetails: {
      flex: 1,
      justifyContent: 'space-between',
      gap: 8,
      minWidth: 0,
    },
    menuPreviewCopy: {
      gap: 5,
    },
    menuPreviewTitleRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
    },
    menuPreviewName: {
      flex: 1,
      color: COLORS.title,
      fontSize: 14,
      lineHeight: 18,
      fontWeight: '800',
      letterSpacing: -0.1,
    },
    menuPreviewDescription: {
      color: COLORS.muted,
      fontSize: 11,
      lineHeight: 15,
      fontWeight: '500',
    },
    menuPreviewFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    menuPreviewPrice: {
      color: COLORS.title,
      fontSize: 15,
      fontWeight: '900',
      letterSpacing: -0.2,
    },
    menuPreviewLoading: {
      minHeight: 74,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 9,
    },
    menuPreviewEmpty: {
      minHeight: 66,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
      paddingHorizontal: 10,
    },
    menuPreviewStatus: {
      color: COLORS.muted,
      fontSize: 12,
      lineHeight: 17,
      textAlign: 'center',
      fontWeight: '500',
    },
    menuRetryButton: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: 16,
      backgroundColor: COLORS.primaryLight,
      borderWidth: 1,
      borderColor: COLORS.primaryBorder,
    },
    menuRetryButtonText: {
      color: COLORS.primary,
      fontSize: 12,
      fontWeight: '800',
    },
    menuViewAllButton: {
      minHeight: 42,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 7,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.border,
      marginTop: 2,
    },
    menuViewAllText: {
      color: COLORS.primary,
      fontSize: 12,
      fontWeight: '800',
      letterSpacing: 0.1,
    },
    cardPressed: {
      opacity: 0.78,
    },
    sectionHeading: {
      fontSize: 15,
      fontWeight: '900',
      color: COLORS.title,
      letterSpacing: -0.1,
    },
    descriptionText: {
      fontSize: 13,
      color: COLORS.muted,
      lineHeight: 20,
      fontWeight: '500',
    },
    hoursRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 9,
      marginTop: 4,
    },
    hoursIconWrap: {
      width: 28,
      height: 28,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: COLORS.primaryLight,
    },
    hoursText: {
      flex: 1,
      fontSize: 12,
      color: COLORS.muted,
      fontWeight: '600',
      lineHeight: 17,
    },
    categoryDrawerBackdrop: {
      flex: 1,
      alignItems: 'flex-end',
    },
    categoryDrawer: {
      height: '100%',
      alignSelf: 'flex-end',
      borderTopLeftRadius: 30,
      borderBottomLeftRadius: 30,
      backgroundColor: COLORS.surface,
      shadowColor: '#000',
      shadowOffset: { width: -8, height: 0 },
      shadowOpacity: 0.26,
      shadowRadius: 24,
      elevation: 22,
    },
    categoryDrawerHeader: {
      minHeight: 66,
      paddingHorizontal: 16,
      paddingBottom: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: COLORS.border,
    },
    categoryDrawerHeading: { flex: 1 },
    categoryDrawerTitle: {
      color: COLORS.title,
      fontSize: 18,
      fontWeight: '900',
      letterSpacing: -0.25,
    },
    categoryDrawerCount: {
      marginTop: 3,
      color: COLORS.muted,
      fontSize: 12,
      fontWeight: '600',
    },
    categoryDrawerClose: {
      width: 42,
      height: 42,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 21,
      backgroundColor: COLORS.surfaceSubtle,
    },
    categoryDrawerList: {
      paddingHorizontal: 12,
      paddingTop: 14,
      paddingBottom: 24,
      gap: 8,
    },
    categoryDrawerItem: {
      minHeight: 70,
      paddingHorizontal: 10,
      flexDirection: 'row',
      alignItems: 'center',
      borderRadius: 18,
      borderWidth: 1,
      borderColor: 'transparent',
      backgroundColor: COLORS.background,
    },
    categoryDrawerItemActive: {
      borderColor: COLORS.primaryBorder,
      backgroundColor: isDark ? 'rgba(255,107,0,0.14)' : COLORS.primaryLight,
    },
    categoryDrawerItemPressed: { opacity: 0.72 },
    categoryDrawerIcon: {
      width: 48,
      height: 48,
      overflow: 'hidden',
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 15,
      backgroundColor: COLORS.surface,
    },
    categoryDrawerIconActive: { backgroundColor: COLORS.primary },
    categoryDrawerIconImage: {
      width: '100%',
      height: '100%',
      resizeMode: 'cover',
    },
    categoryDrawerCopy: { flex: 1, marginHorizontal: 11 },
    categoryDrawerItemName: {
      color: COLORS.title,
      fontSize: 13,
      fontWeight: '800',
      lineHeight: 18,
    },
    categoryDrawerItemNameActive: { color: COLORS.primary },
    categoryDrawerItemCount: {
      marginTop: 3,
      color: COLORS.muted,
      fontSize: 11,
      fontWeight: '600',
    },
    // Sticky bottom bar
    stickyBottomBar: {
      position: 'absolute',
      bottom: 0,
      left: 0,
      right: 0,
      backgroundColor: COLORS.surface,
      paddingTop: 12,
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: COLORS.borderLight,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: isDark ? 0.28 : 0.08,
      shadowRadius: 12,
      elevation: 9,
    },
    reservationButton: {
      minHeight: 46,
      marginBottom: 9,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.primaryBorder,
      backgroundColor: COLORS.primaryLight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    reservationButtonText: {
      color: COLORS.primary,
      fontSize: 13,
      fontWeight: '900',
      letterSpacing: 0.1,
    },
    fullMenuButton: {
      borderRadius: 18,
      overflow: 'hidden',
      shadowColor: COLORS.primary,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 4,
    },
    gradientBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 15,
      paddingHorizontal: 20,
    },
    menuBtnContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    menuBtnText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: '900',
      letterSpacing: 0.2,
    },
  });
