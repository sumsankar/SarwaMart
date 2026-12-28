import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  Modal,
  FlatList,
  Linking,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Keyboard,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  pickImagesFromGallery,
  captureImageFromCamera,
} from '../../utils/mediaPicker';
import { RootStackParams } from '../../navigation/RootNavigator';
import { Header } from '../../components/ui/Header';
import { AppBar } from '../../components/ui/AppBar';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Icon } from '../../components/ui/Icon';
import { ChipRowSkeleton, PickerListSkeleton } from '../../components/ui/Skeleton';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import { useOfflineStore } from '../../store/offlineStore';
import {
  CreateOrUpdateListingPayload,
  ListingFreshness,
  ListingGrade,
  ListingSaleType,
  ListingUom,
  ListingValidityHours,
  SellerCategoryItem,
  SellerSubcategoryItem,
  SellerSupplyLocation,
  SubcategoryDimensionDef,
  createListing,
  deleteListingImage,
  extractEntityId,
  fetchSellerCategoriesWithSubcategories,
  fetchSellerSupplyLocationsWithFallback,
  fetchSubcategoriesForCategory,
  getApiUrl,
  getListingById,
  getSellerCategories,
  getSellerProductTypeLabel,
  getSellerSubcategories,
  getSellerSupplyLocationLabel,
  getSellerSupplyLocations,
  getSubcategoryDimensions,
  isSellerAqua,
  submitListingForApproval,
  updateListing,
  uploadListingImages,
} from '../../services/sellerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const STEP_TITLES = [
  'Product info',
  'Pricing & specs',
  'Bidding rules',
  'Photos & submit',
];

const UOM_OPTIONS: { code: ListingUom; label: string }[] = [
  { code: 'kg', label: 'Kilograms (kg)' },
  { code: 'ton', label: 'Metric Ton (ton)' },
  { code: 'box', label: 'Boxes (box)' },
];

const FRESHNESS_OPTIONS: { code: ListingFreshness; label: string }[] = [
  { code: 'Live', label: 'Live' },
  { code: 'FreshOnIce', label: 'Fresh on Ice' },
  { code: 'Frozen', label: 'Frozen' },
  { code: 'Processed', label: 'Processed' },
];

const GRADE_OPTIONS: { code: ListingGrade; label: string }[] = [
  { code: 'A', label: 'Grade A' },
  { code: 'B', label: 'Grade B' },
  { code: 'C', label: 'Grade C' },
  { code: 'Ungraded', label: 'Ungraded' },
];

const VALIDITY_OPTIONS: ListingValidityHours[] = [12, 24, 36, 48, 60, 72];

interface PhotoEntry {
  id: string;
  uri: string;
  name?: string;
  mimeType?: string;
  base64?: string;
  isPrimary: boolean;
  isServerPhoto?: boolean;
  serverImageId?: string;
}

export const CreateItemScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const tr = useT();
  const { showToast, apiBaseUrl, token, user, fetchUserProfile } = useAppStore();

  const mode: 'create' | 'edit' | 'duplicate' = route.params?.mode || 'create';
  const routeListingId: string | undefined = route.params?.listingId;
  const initialListing: any = route.params?.initialListing;

  const [step, setStep] = useState<number>(0); // 0..3
  const [loadingProfile, setLoadingProfile] = useState(false);

  // Track created/edited listing ID so retries never duplicate a listing (§5.5)
  const [savedListingId, setSavedListingId] = useState<string | null>(
    mode === 'edit' && routeListingId ? String(routeListingId) : null
  );

  // Step 1 fields
  const [categories, setCategories] = useState<SellerCategoryItem[]>([]);
  const [subcategories, setSubcategories] = useState<SellerSubcategoryItem[]>([]);
  const [loadingCategories, setLoadingCategories] = useState<boolean>(false);
  const [loadingSubcategories, setLoadingSubcategories] = useState<boolean>(false);
  const [categoryId, setCategoryId] = useState<string>('');
  const [subcategoryId, setSubcategoryId] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  // Step 2 fields
  const [quantity, setQuantity] = useState<string>('');
  const [uom, setUom] = useState<ListingUom>('kg');
  const [askingPrice, setAskingPrice] = useState<string>('');
  const [freshness, setFreshness] = useState<ListingFreshness>('FreshOnIce');
  const [grade, setGrade] = useState<ListingGrade>('A');
  const [selectedLocation, setSelectedLocation] = useState<string>('');
  const [dimensions, setDimensions] = useState<SubcategoryDimensionDef[]>([]);
  const [dimensionValues, setDimensionValues] = useState<Record<string, string>>({});
  const [loadingDimensions, setLoadingDimensions] = useState(false);

  // Step 3 fields
  const [saleType, setSaleType] = useState<ListingSaleType>('Bid');
  const [allowPartialBids, setAllowPartialBids] = useState<boolean>(true);
  const [minBidQuantity, setMinBidQuantity] = useState<string>('');
  const [validityHours, setValidityHours] = useState<ListingValidityHours>(24);

  // Step 4 fields
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [deletedServerImageIds, setDeletedServerImageIds] = useState<string[]>([]);
  const [uploadedLocalPhotoIds, setUploadedLocalPhotoIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitAction, setSubmitAction] = useState<'draft' | 'submit' | null>(null);

  // Bottom-sheet modals
  const [showCatSheet, setShowCatSheet] = useState(false);
  const [showSubSheet, setShowSubSheet] = useState(false);
  const [showLocSheet, setShowLocSheet] = useState(false);
  const [activeDropdownDim, setActiveDropdownDim] = useState<SubcategoryDimensionDef | null>(null);

  // Field validation errors
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string>('');
  const [fallbackLocations, setFallbackLocations] = useState<SellerSupplyLocation[]>([]);

  const aqua = isSellerAqua(user);
  const productTypeLabel = getSellerProductTypeLabel(user);
  const supplyLocationLabel = getSellerSupplyLocationLabel(user);
  const supplyLocations: SellerSupplyLocation[] = useMemo(() => {
    const fromUser = getSellerSupplyLocations(user);
    return fromUser.length > 0 ? fromUser : fallbackLocations;
  }, [user, fallbackLocations]);

  // Refresh user profile if needed
  const ensureSellerProfile = useCallback(async () => {
    setLoadingProfile(true);
    try {
      await fetchUserProfile();
      const latestUser = useAppStore.getState().user;
      const locs = await fetchSellerSupplyLocationsWithFallback(token, apiBaseUrl, latestUser || user);
      if (locs.length > 0) {
        setFallbackLocations(locs);
      }
    } finally {
      setLoadingProfile(false);
    }
  }, [fetchUserProfile, token, apiBaseUrl, user]);

  useEffect(() => {
    if (!user || getSellerSupplyLocations(user).length === 0) {
      ensureSellerProfile();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Populate seller categories with nested subcategories from /categories/mine + /categories fallback
  const loadCategories = useCallback(async () => {
    // Immediate seed from profile if available while full subcategories load
    const profileCats = getSellerCategories(user);
    if (profileCats.length > 0 && categories.length === 0) {
      setCategories(profileCats);
      if (profileCats.length === 1 && !categoryId) {
        setCategoryId(profileCats[0].id);
      }
    }

    setLoadingCategories(true);
    try {
      const enriched = await fetchSellerCategoriesWithSubcategories(token, apiBaseUrl, user);
      if (enriched.length > 0) {
        setCategories(enriched);
        if (enriched.length === 1 && !categoryId) {
          setCategoryId(enriched[0].id);
        }
      }
    } catch (e) {
      console.warn('[CreateItemScreen] loadCategories error:', e);
    } finally {
      setLoadingCategories(false);
    }
  }, [user, apiBaseUrl, token, categoryId, categories.length]);

  useEffect(() => {
    loadCategories();
  }, [user?.id, user?.productTypeId, apiBaseUrl, token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-select first supply location when not yet selected
  useEffect(() => {
    if (supplyLocations.length > 0 && !selectedLocation) {
      setSelectedLocation(supplyLocations[0].name);
    }
  }, [supplyLocations, selectedLocation]);

  // Populate subcategories when categoryId or categories changes
  const loadSubcategoriesForSelectedCategory = useCallback(
    async (targetCatId: string) => {
      if (!targetCatId) {
        setSubcategories([]);
        return;
      }

      // 1. Check if selected category in `categories` already has nested `subcategories`
      const selectedCat = categories.find(c => sameGuid(c.id, targetCatId));
      if (selectedCat?.subcategories && selectedCat.subcategories.length > 0) {
        const subs = selectedCat.subcategories;
        setSubcategories(subs);
        setSubcategoryId(prev =>
          prev && subs.some(s => sameGuid(s.id, prev)) ? prev : subs[0].id
        );
        return;
      }

      // 2. Otherwise fetch subcategories for this category from API / profile
      setLoadingSubcategories(true);
      try {
        const subs = await fetchSubcategoriesForCategory(
          token,
          apiBaseUrl,
          targetCatId,
          categories,
          user
        );
        setSubcategories(subs);
        if (subs.length > 0) {
          setSubcategoryId(prev =>
            prev && subs.some(s => sameGuid(s.id, prev)) ? prev : subs[0].id
          );
        }
      } catch (e) {
        console.warn('[CreateItemScreen] loadSubcategoriesForSelectedCategory error:', e);
      } finally {
        setLoadingSubcategories(false);
      }
    },
    [categories, token, apiBaseUrl, user]
  );

  useEffect(() => {
    if (!categoryId) {
      setSubcategories([]);
      return;
    }
    loadSubcategoriesForSelectedCategory(categoryId);
  }, [categoryId, categories]); // eslint-disable-line react-hooks/exhaustive-deps

  // Load dynamic dimensions when subcategoryId changes
  useEffect(() => {
    if (!subcategoryId) {
      setDimensions([]);
      return;
    }
    let cancelled = false;
    setLoadingDimensions(true);
    getSubcategoryDimensions(token, apiBaseUrl, subcategoryId, categoryId)
      .then(defs => {
        if (!cancelled) {
          setDimensions(defs);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDimensions(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subcategoryId, categoryId, token, apiBaseUrl]);

  // Prefill fields in Edit or Duplicate mode
  useEffect(() => {
    const hydrateFromListing = (src: any) => {
      if (!src) return;
      if (src.categoryId) setCategoryId(String(src.categoryId));
      if (src.subcategoryId) setSubcategoryId(String(src.subcategoryId));
      if (src.name || src.productName) setName(String(src.name || src.productName));
      if (src.description) setDescription(String(src.description));
      if (src.quantity !== undefined) setQuantity(String(src.quantity));

      const rawUom = String(src.uom || 'kg').toLowerCase();
      if (rawUom.includes('ton')) setUom('ton');
      else if (rawUom.includes('box')) setUom('box');
      else setUom('kg');

      const price = src.askingPrice ?? src.pricePerUnit ?? src.priceNum;
      if (price !== undefined) setAskingPrice(String(price));

      const rawFresh = String(src.freshness || 'FreshOnIce');
      if (/live/i.test(rawFresh)) setFreshness('Live');
      else if (/frozen/i.test(rawFresh)) setFreshness('Frozen');
      else if (/process/i.test(rawFresh)) setFreshness('Processed');
      else setFreshness('FreshOnIce');

      const rawGrade = String(src.grade || 'A').replace(/grade\s*/i, '').trim();
      if (['A', 'B', 'C', 'Ungraded'].includes(rawGrade)) {
        setGrade(rawGrade as ListingGrade);
      }

      if (src.region || src.location) {
        setSelectedLocation(String(src.region || src.location));
      }

      const isDirect = Boolean(src.isDirectSale) || String(src.saleType || '').toLowerCase() === 'directsale';
      setSaleType(isDirect ? 'DirectSale' : 'Bid');
      setAllowPartialBids(src.allowPartialBids !== undefined ? Boolean(src.allowPartialBids) : true);
      if (src.minBidQuantity) setMinBidQuantity(String(src.minBidQuantity));

      const vh = Number(src.validityHours || 24);
      if ([12, 24, 36, 48, 60, 72].includes(vh)) {
        setValidityHours(vh as ListingValidityHours);
      }

      if (Array.isArray(src.dimensions)) {
        const map: Record<string, string> = {};
        src.dimensions.forEach((d: any) => {
          const key = String(d.subcategoryDimensionId || d.dimensionId || d.id || '');
          if (key && d.value !== undefined && d.value !== null) {
            map[key] = String(d.value);
          }
        });
        setDimensionValues(map);
      }

      if (mode === 'edit' && Array.isArray(src.images)) {
        const existingPhotos: PhotoEntry[] = src.images
          .map((im: any, idx: number) => ({
            id: `srv_${im.id || idx}`,
            uri: im.url || im.imageUrl || im.thumbnailUrl || '',
            isPrimary: Boolean(im.isPrimary) || idx === 0,
            isServerPhoto: true,
            serverImageId: String(im.id || im.imageId || idx),
          }))
          .filter((p: PhotoEntry) => p.uri.length > 0);
        setPhotos(existingPhotos);
      }
    };

    if (initialListing) {
      hydrateFromListing(initialListing);
    }
    if (routeListingId) {
      getListingById(token, apiBaseUrl, routeListingId)
        .then(full => hydrateFromListing(full))
        .catch(() => {});
    }
  }, [routeListingId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCategoryName = useMemo(
    () => categories.find(c => sameGuid(c.id, categoryId))?.name || '',
    [categories, categoryId]
  );

  const selectedSubcategoryName = useMemo(
    () => subcategories.find(s => sameGuid(s.id, subcategoryId))?.name || '',
    [subcategories, subcategoryId]
  );

  // Auto-suggest product name when category/subcategory is selected and name is still empty
  useEffect(() => {
    if (mode !== 'create') return;
    const baseLabel = selectedSubcategoryName || selectedCategoryName;
    if (baseLabel && (!name.trim() || name.endsWith('— Fresh Harvest'))) {
      setName(`${baseLabel} — Fresh Harvest`);
    }
  }, [selectedCategoryName, selectedSubcategoryName, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalValue = useMemo(() => {
    const q = parseFloat(quantity);
    const p = parseFloat(askingPrice);
    if (isNaN(q) || isNaN(p) || q <= 0 || p <= 0) return 0;
    return q * p;
  }, [quantity, askingPrice]);

  // Step-by-step validation (§5.3 & §17.1)
  const validateStep = (targetStep: number): boolean => {
    const nextErrors: Record<string, string> = {};

    if (targetStep === 0) {
      if (!categoryId) nextErrors.categoryId = 'Please select a category.';
      if (subcategories.length > 0 && !subcategoryId) {
        nextErrors.subcategoryId = 'Please select a subcategory.';
      }
      const cleanName = name.trim();
      if (cleanName.length < 3) {
        nextErrors.name = 'Listing headline name is required (min 3 characters).';
      } else if (cleanName.length > 150) {
        nextErrors.name = 'Listing name cannot exceed 150 characters.';
      }
      if (description.length > 2000) {
        nextErrors.description = 'Description cannot exceed 2000 characters.';
      }
    } else if (targetStep === 1) {
      const q = parseFloat(quantity);
      if (isNaN(q) || q <= 0) {
        nextErrors.quantity = 'Total quantity must be a positive number greater than 0.';
      }
      const p = parseFloat(askingPrice);
      if (isNaN(p) || p <= 0) {
        nextErrors.askingPrice = 'Price per unit must be a positive number greater than 0.';
      }
      if (supplyLocations.length > 0 && !selectedLocation.trim()) {
        nextErrors.selectedLocation = `Please select the sourcing ${supplyLocationLabel.toLowerCase()}.`;
      }
      dimensions.forEach(dim => {
        if (dim.isMandatory) {
          const val = (
            dimensionValues[dim.subcategoryDimensionId] ||
            dimensionValues[dim.id] ||
            (dim.dimensionId ? dimensionValues[dim.dimensionId] : '') ||
            ''
          ).trim();
          if (!val || val === 'false') {
            nextErrors[`dim_${dim.subcategoryDimensionId}`] = `"${dim.label}" is a required dimension.`;
          }
        }
      });
    } else if (targetStep === 2) {
      if (allowPartialBids && minBidQuantity.trim().length > 0) {
        const minQ = parseFloat(minBidQuantity);
        const totalQ = parseFloat(quantity);
        if (isNaN(minQ) || minQ <= 0) {
          nextErrors.minBidQuantity = 'Minimum bid quantity must be a positive number greater than 0.';
        } else if (!isNaN(totalQ) && minQ > totalQ) {
          nextErrors.minBidQuantity = 'Minimum bid quantity cannot exceed the total available quantity.';
        }
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      const firstMsg = Object.values(nextErrors)[0];
      setSubmitError(firstMsg);
      showToast(firstMsg, 'error');
      Alert.alert('Validation Error', firstMsg);
      return false;
    }
    setSubmitError('');
    return true;
  };

  const handleNext = () => {
    if (!validateStep(step)) return;
    if (step === 1 && allowPartialBids && !minBidQuantity.trim()) {
      const q = parseFloat(quantity);
      if (!isNaN(q) && q > 0) {
        setMinBidQuantity(String(Math.max(1, Math.round(q * 0.1))));
      }
    }
    if (step < 3) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
    else nav.goBack();
  };

  // Photo Picker Handlers (Bare RN — auto-compresses for coastal offline-first uploads)
  const pickFromGallery = async () => {
    if (photos.length >= 5) {
      showToast('Maximum 5 photos allowed per listing.', 'error');
      return;
    }
    const res = await pickImagesFromGallery({
      selectionLimit: 5 - photos.length,
      quality: 0.75,
      includeBase64: true,
    });
    if (!res.canceled && res.assets.length) {
      setPhotos(prev => {
        const combined = [...prev];
        res.assets.forEach((asset, idx) => {
          if (combined.length < 5) {
            combined.push({
              id: `loc_${Date.now()}_${idx}`,
              uri: asset.uri,
              name: asset.fileName || `photo_${Date.now()}_${idx}.jpg`,
              mimeType: asset.mimeType || 'image/jpeg',
              base64: asset.base64 || undefined,
              isPrimary: combined.length === 0,
            });
          }
        });
        return combined;
      });
    }
  };

  const captureFromCamera = async () => {
    if (photos.length >= 5) {
      showToast('Maximum 5 photos allowed per listing.', 'error');
      return;
    }
    const res = await captureImageFromCamera({
      quality: 0.75,
      includeBase64: true,
    });
    if (res.permissionDenied) {
      showToast('Camera permission is required to take a photo.', 'error');
      return;
    }
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      setPhotos(prev => [
        ...prev,
        {
          id: `cam_${Date.now()}`,
          uri: asset.uri,
          name: asset.fileName || `camera_${Date.now()}.jpg`,
          mimeType: asset.mimeType || 'image/jpeg',
          base64: asset.base64 || undefined,
          isPrimary: prev.length === 0,
        },
      ]);
    }
  };

  const setPrimaryPhoto = (id: string) => {
    setPhotos(prev => prev.map(p => ({ ...p, isPrimary: p.id === id })));
  };

  const removePhoto = (photo: PhotoEntry) => {
    if (photo.isServerPhoto && photo.serverImageId) {
      setDeletedServerImageIds(prev => [...prev, photo.serverImageId!]);
    }
    setPhotos(prev => {
      const remaining = prev.filter(p => p.id !== photo.id);
      if (remaining.length > 0 && !remaining.some(p => p.isPrimary)) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      return remaining;
    });
  };

  // Pick upload dimension file/image
  const handlePickUploadDimension = async (dim: SubcategoryDimensionDef) => {
    const res = await pickImagesFromGallery({
      selectionLimit: 1,
      quality: 0.75,
      includeBase64: false,
    });
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      const fileLabel = asset.fileName || asset.uri.split('/').pop() || 'uploaded_spec.jpg';
      setDimensionValues(prev => ({
        ...prev,
        [dim.subcategoryDimensionId]: fileLabel,
      }));
    }
  };

  // Sequential Save / Submit Flow (§5.4 & §5.5)
  const handleSaveOrSubmit = async (action: 'draft' | 'submit') => {
    setSubmitError('');

    if (!validateStep(0)) {
      setStep(0);
      return;
    }
    if (!validateStep(1)) {
      setStep(1);
      return;
    }
    if (!validateStep(2)) {
      setStep(2);
      return;
    }

    setSubmitting(true);
    setSubmitAction(action);

    const selectedCatObj = categories.find(c => sameGuid(c.id, categoryId));
    const matchedSupplyLoc = supplyLocations.find(
      l =>
        l.name === selectedLocation ||
        `${l.name}, ${l.districtName}` === selectedLocation
    );
    const regionName = (
      matchedSupplyLoc?.name ||
      selectedLocation.split(',')[0] ||
      selectedLocation ||
      user?.branchName ||
      user?.selectedBranch?.name ||
      'Kakinada Hub'
    ).trim();
    const resolvedBranchId =
      user?.branchId ||
      user?.nearestBranchId ||
      user?.selectedBranch?.id ||
      user?.branch?.id ||
      null;

    const numericPrice = Number(parseFloat(askingPrice).toFixed(2));
    const numericQty = Number(parseFloat(quantity).toFixed(3));
    const defaultMinBid = Math.max(1, Math.round(numericQty * 0.1));
    const numericMinBid = allowPartialBids
      ? minBidQuantity.trim() && !isNaN(parseFloat(minBidQuantity)) && parseFloat(minBidQuantity) > 0
        ? Number(parseFloat(minBidQuantity).toFixed(3))
        : defaultMinBid
      : null;

    const mappedDimensions = dimensions
      .map(d => {
        const rawVal =
          dimensionValues[d.subcategoryDimensionId] ??
          dimensionValues[d.id] ??
          (d.dimensionId ? dimensionValues[d.dimensionId] : undefined) ??
          dimensionValues[d.name];
        if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
          return null;
        }
        const dimUuid = d.dimensionId || d.id || d.subcategoryDimensionId;
        return {
          dimensionId: dimUuid,
          subcategoryDimensionId: d.subcategoryDimensionId || dimUuid,
          value: String(rawVal).trim(),
        };
      })
      .filter(
        (item): item is { dimensionId: string; subcategoryDimensionId: string; value: string } =>
          item !== null && Boolean(item.dimensionId)
      );

    const payload: CreateOrUpdateListingPayload = {
      categoryId,
      subcategoryId: subcategoryId || null,
      name: name.trim(),
      description: description.trim() || `${name.trim()} — Fresh stock from ${regionName}`,
      quantity: numericQty,
      uom,
      pricePerUnit: numericPrice,
      askingPrice: numericPrice,
      freshness,
      grade,
      region: regionName,
      branchId: resolvedBranchId ? String(resolvedBranchId) : null,
      saleType,
      isDirectSale: saleType === 'DirectSale',
      allowPartialBids,
      minBidQuantity: numericMinBid,
      validityHours,
      categoryIconUrl: selectedCatObj?.iconUrl || undefined,
      dimensions: mappedDimensions,
    };

    let currentId = savedListingId;
    let assignedItemNo = '';
    let failedPhase: 'photos' | 'submit' | null = null;
    let photoWarning = '';

    // Offline-First Outbox Fallback: never lose a fisherman's listing when signal drops
    const offlineState = useOfflineStore.getState();
    const queueListingOffline = async () => {
      await offlineState.enqueue({
        priority: 'P1',
        type: 'create_listing',
        title: `${name.trim()} (${numericQty} ${uom} @ ₹${numericPrice})`,
        subtitle:
          action === 'submit'
            ? 'Queued to submit for branch approval when signal returns'
            : 'Queued to save as draft when signal returns',
        payload: {
          listingPayload: payload,
          photos: photos.filter(p => !p.isServerPhoto),
          action,
        },
      });
      showToast('Saved offline — will auto-sync when internet returns.', 'info');
      Alert.alert(
        'Saved Safely Offline',
        'No internet signal right now. Your listing and compressed photos are saved on your phone and will automatically upload to SarwaMart once signal returns.',
        [{ text: 'OK', onPress: () => nav.goBack() }]
      );
    };

    if (!offlineState.isOnline) {
      await queueListingOffline();
      setSubmitting(false);
      setSubmitAction(null);
      return;
    }

    try {
      // 1. Create or Update Listing
      if (!currentId) {
        const created = await createListing(token, apiBaseUrl, payload);
        currentId = extractEntityId(created);
        assignedItemNo = String(
          created?.itemNo ||
            created?.listingNumber ||
            created?.code ||
            created?.value?.itemNo ||
            ''
        );
        if (!currentId) {
          throw new Error('Listing created, but server did not return a listing ID.');
        }
        setSavedListingId(currentId);
      } else {
        const updated = await updateListing(token, apiBaseUrl, currentId, payload);
        assignedItemNo = String(updated?.itemNo || initialListing?.itemNo || '');
      }

      // 2. Upload any new local photos in batch: POST /api/v1/listings/{id}/images
      const newLocalPhotos = photos.filter(
        p => !p.isServerPhoto && !uploadedLocalPhotoIds.includes(p.id)
      );
      if (newLocalPhotos.length > 0) {
        try {
          failedPhase = 'photos';
          await uploadListingImages(token, apiBaseUrl, currentId, newLocalPhotos);
          setUploadedLocalPhotoIds(prev => [...prev, ...newLocalPhotos.map(p => p.id)]);
          failedPhase = null;
        } catch (photoErr: any) {
          console.warn('[CreateItemScreen] Photo upload warning:', photoErr);
          photoWarning = photoErr?.message || 'Photos could not be uploaded';
          failedPhase = null;
        }
      }

      // 3. Delete any removed server images (when editing)
      for (const imgId of deletedServerImageIds) {
        try {
          await deleteListingImage(token, apiBaseUrl, currentId, imgId);
        } catch {
          // ignore
        }
      }
      setDeletedServerImageIds([]);

      // 4. If 'submit', call POST /api/v1/listings/{id}/submit
      if (action === 'submit') {
        failedPhase = 'submit';
        const submitRes = await submitListingForApproval(token, apiBaseUrl, currentId);
        failedPhase = null;
        if (!assignedItemNo && (submitRes?.itemNo || submitRes?.value?.itemNo)) {
          assignedItemNo = String(submitRes.itemNo || submitRes.value?.itemNo);
        }
        const successMsg = assignedItemNo
          ? `Listing ${assignedItemNo} submitted for approval!`
          : 'Listing submitted for approval!';
        showToast(
          photoWarning ? `${successMsg} (${photoWarning})` : successMsg,
          'success'
        );
      } else {
        const draftMsg = assignedItemNo
          ? `Listing ${assignedItemNo} saved as draft`
          : 'Draft saved';
        showToast(
          photoWarning ? `${draftMsg} (${photoWarning})` : draftMsg,
          'success'
        );
      }

      nav.replace('ItemDetailSeller', { listingId: currentId });
    } catch (err: any) {
      const errMsg = err?.message || 'Could not submit listing. Please try again.';
      // §5.5 Partial-failure handling
      if (currentId) {
        const reason =
          failedPhase === 'submit'
            ? `it couldn't be submitted (${errMsg})`
            : errMsg;
        const partialMsg = `Your listing was saved as a draft, but ${reason}.`;
        setSubmitError(partialMsg);
        showToast(partialMsg, 'error');
        Alert.alert(
          'Saved as Draft',
          `${partialMsg}\n\nYou can tap "Submit for Approval" again to retry or view your draft.`,
          [
            { text: 'Stay & Retry', style: 'cancel' },
            {
              text: 'Open Listing',
              onPress: () => nav.replace('ItemDetailSeller', { listingId: currentId! }),
            },
          ]
        );
      } else {
        setSubmitError(errMsg);
        showToast(errMsg, 'error');
        Alert.alert('Submission Failed', errMsg);
      }
    } finally {
      setSubmitting(false);
      setSubmitAction(null);
    }
  };

  // Render Dynamic Subcategory Dimension Input for all 7 controlTypes (§5 Step 2.7)
  const renderDimensionControl = (dim: SubcategoryDimensionDef) => {
    const key = dim.subcategoryDimensionId;
    const currentVal = dimensionValues[key] || '';
    const errText = errors[`dim_${key}`];
    const ctrl = dim.controlType.toLowerCase();
    const labelWithUnit = `${dim.label}${dim.unit ? ` (${dim.unit})` : ''}${dim.isMandatory ? ' *' : ''}`;

    // 1. Checkbox (boolean toggle)
    if (ctrl === 'checkbox') {
      const checked = currentVal === 'true';
      return (
        <View key={key} style={styles.dimBlock}>
          <TouchableOpacity
            style={styles.toggleCard}
            activeOpacity={0.8}
            onPress={() =>
              setDimensionValues(prev => ({
                ...prev,
                [key]: checked ? 'false' : 'true',
              }))
            }
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.fieldLabel}>{labelWithUnit}</Text>
            </View>
            <View style={[styles.checkboxBox, checked && styles.checkboxBoxActive]}>
              {checked && <Icon name="check" size={14} color="#fff" />}
            </View>
          </TouchableOpacity>
          {errText ? <Text style={styles.errText}>{errText}</Text> : null}
        </View>
      );
    }

    // 2. DropdownList (bottom-sheet single select)
    if (ctrl === 'dropdownlist' && dim.options.length > 0) {
      return (
        <View key={key} style={styles.dimBlock}>
          <Text style={styles.fieldLabel}>{labelWithUnit}</Text>
          <TouchableOpacity
            style={[styles.pickerBtn, Boolean(errText) && styles.inputError]}
            onPress={() => setActiveDropdownDim(dim)}
          >
            <Text style={[styles.pickerBtnText, !currentVal && { color: T.text3 }]}>
              {currentVal || `Select ${dim.label}`}
            </Text>
            <Icon name="chevronD" size={16} color={T.text2} />
          </TouchableOpacity>
          {errText ? <Text style={styles.errText}>{errText}</Text> : null}
        </View>
      );
    }

    // 3. RadioButtonList (vertical radio list)
    if (ctrl === 'radiobuttonlist' && dim.options.length > 0) {
      return (
        <View key={key} style={styles.dimBlock}>
          <Text style={styles.fieldLabel}>{labelWithUnit}</Text>
          <View style={styles.radioListWrap}>
            {dim.options.map(opt => {
              const selected = currentVal === opt.value;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.radioListRow, selected && styles.radioListRowActive]}
                  onPress={() => setDimensionValues(prev => ({ ...prev, [key]: opt.value }))}
                >
                  <View style={[styles.radioOuter, selected && styles.radioOuterActive]}>
                    {selected && <View style={styles.radioInner} />}
                  </View>
                  <Text style={[styles.radioListLabel, selected && styles.radioListLabelActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errText ? <Text style={styles.errText}>{errText}</Text> : null}
        </View>
      );
    }

    // 4. RadioButton (horizontal radio pills)
    if (ctrl === 'radiobutton' && dim.options.length > 0) {
      return (
        <View key={key} style={styles.dimBlock}>
          <Text style={styles.fieldLabel}>{labelWithUnit}</Text>
          <View style={styles.chipRow}>
            {dim.options.map(opt => {
              const selected = currentVal === opt.value;
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.choiceChip, selected && styles.choiceChipActive]}
                  onPress={() => setDimensionValues(prev => ({ ...prev, [key]: opt.value }))}
                >
                  <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errText ? <Text style={styles.errText}>{errText}</Text> : null}
        </View>
      );
    }

    // 5. CheckboxList (multi-select chips)
    if (ctrl === 'checkboxlist' && dim.options.length > 0) {
      const selectedArr = currentVal
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const toggleOpt = (val: string) => {
        const next = selectedArr.includes(val)
          ? selectedArr.filter(x => x !== val)
          : [...selectedArr, val];
        setDimensionValues(prev => ({ ...prev, [key]: next.join(', ') }));
      };
      return (
        <View key={key} style={styles.dimBlock}>
          <Text style={styles.fieldLabel}>{labelWithUnit}</Text>
          <View style={styles.chipRow}>
            {dim.options.map(opt => {
              const selected = selectedArr.includes(opt.value);
              return (
                <TouchableOpacity
                  key={opt.id}
                  style={[styles.choiceChip, selected && styles.choiceChipActive]}
                  onPress={() => toggleOpt(opt.value)}
                >
                  <Text style={[styles.choiceChipText, selected && styles.choiceChipTextActive]}>
                    {selected ? `✓ ${opt.label}` : opt.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {errText ? <Text style={styles.errText}>{errText}</Text> : null}
        </View>
      );
    }

    // 6. Upload (file/image upload)
    if (ctrl === 'upload') {
      return (
        <View key={key} style={styles.dimBlock}>
          <Text style={styles.fieldLabel}>{labelWithUnit}</Text>
          <TouchableOpacity
            style={[styles.uploadSpecBtn, Boolean(errText) && styles.inputError]}
            onPress={() => handlePickUploadDimension(dim)}
          >
            <Icon name="camera" size={16} color={T.navy} />
            <Text style={styles.uploadSpecBtnText} numberOfLines={1}>
              {currentVal || `Upload ${dim.label}`}
            </Text>
          </TouchableOpacity>
          {errText ? <Text style={styles.errText}>{errText}</Text> : null}
        </View>
      );
    }

    // 7. Default: Textbox
    return (
      <View key={key} style={styles.dimBlock}>
        <Input
          label={labelWithUnit}
          value={currentVal}
          onChangeText={val => setDimensionValues(prev => ({ ...prev, [key]: val }))}
          placeholder={dim.placeholder || `Enter ${dim.label}`}
        />
        {errText ? <Text style={styles.errText}>{errText}</Text> : null}
      </View>
    );
  };

  const screenTitle =
    mode === 'edit'
      ? 'Edit Listing'
      : mode === 'duplicate'
      ? 'Duplicate Listing'
      : 'Create Listing';

  // §5.2 Precondition blocking banner if seller has no mapped ports/farms
  const hasNoSupplyLocations = !loadingProfile && supplyLocations.length === 0;
  const { keyboardVisible, effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <AppBar />

      {/* Curved Royal Marine Navy 4-Step Wizard Crest */}
      <LinearGradient
        colors={['#0A3A82', '#104698', '#0A2758']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.wizardCrest, keyboardVisible && styles.wizardCrestCompact]}
      >
        <View style={styles.crestTopRow}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backGlassBtn}
            activeOpacity={0.8}
          >
            <Icon name="chevronL" size={18} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.crestEyebrow}>
              {tr('STEP')} {step + 1} / 4 · {tr(STEP_TITLES[step]).toUpperCase()}
            </Text>
            <Text style={styles.crestTitle} numberOfLines={1}>
              {tr(screenTitle)}
            </Text>
          </View>
          {keyboardVisible ? (
            <TouchableOpacity
              onPress={() => Keyboard.dismiss()}
              style={styles.doneKbPill}
              activeOpacity={0.85}
            >
              <Text style={styles.doneKbPillText}>{tr('Done')} ✓</Text>
            </TouchableOpacity>
          ) : savedListingId ? (
            <View style={styles.draftSavedBadge}>
              <Text style={styles.draftSavedBadgeText}>{tr('Draft linked')}</Text>
            </View>
          ) : (
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>{step + 1} / 4</Text>
            </View>
          )}
        </View>

        {/* Progress Bar */}
        <View style={styles.stepDotsRow}>
          {STEP_TITLES.map((t, i) => (
            <View
              key={t}
              style={[
                styles.stepBar,
                i <= step ? styles.stepBarActive : styles.stepBarInactive,
              ]}
            />
          ))}
        </View>

        {/* Interactive 4-Step Pill Stepper (hidden while typing to maximize form height) */}
        {!keyboardVisible && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.stepPillsScroll}
          >
            {STEP_TITLES.map((label, idx) => {
              const isCurrent = idx === step;
              const isDone = idx < step;
              return (
                <TouchableOpacity
                  key={label}
                  disabled={!isDone}
                  onPress={() => isDone && setStep(idx)}
                  style={[
                    styles.stepChip,
                    isDone && styles.stepChipDone,
                    isCurrent && styles.stepChipCurrent,
                  ]}
                  activeOpacity={isDone ? 0.8 : 1}
                >
                  <View
                    style={[
                      styles.stepChipNum,
                      isDone && styles.stepChipNumDone,
                      isCurrent && styles.stepChipNumCurrent,
                    ]}
                  >
                    {isDone ? (
                      <Icon name="check" size={10} color="#FFFFFF" />
                    ) : (
                      <Text
                        style={[
                          styles.stepChipNumText,
                          isCurrent && styles.stepChipNumTextCurrent,
                        ]}
                      >
                        {idx + 1}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      styles.stepChipLabel,
                      isDone && styles.stepChipLabelDone,
                      isCurrent && styles.stepChipLabelCurrent,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </LinearGradient>

      {hasNoSupplyLocations ? (
        <View style={styles.blockingWrap}>
          <Card style={styles.blockingCard}>
            <View style={styles.blockingIconCircle}>
              <Icon name="alert" size={28} color={T.danger} />
            </View>
            <Text style={styles.blockingTitle}>
              No {aqua ? 'Inland Aqua Farms' : 'Coastal Ports'} Mapped
            </Text>
            <Text style={styles.blockingBody}>
              {aqua
                ? 'No inland aqua farms are mapped to your profile. Contact your branch to add farms before creating a listing.'
                : 'No coastal ports are mapped to your profile. Contact your branch to add ports before creating a listing.'}
            </Text>
            <View style={styles.blockingActions}>
              <Button
                label="Call Branch"
                onPress={() => Linking.openURL(`tel:${user?.branchPhone || '+911800123456'}`)}
                style={{ flex: 1 }}
              />
              <Button
                label="Refresh Profile"
                variant="secondary"
                onPress={ensureSellerProfile}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1, paddingBottom: effectiveBottomInset }}
        >
          <ScrollView
            contentContainerStyle={[
              styles.scrollContent,
              keyboardVisible && { paddingBottom: 48 },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {submitError ? (
              <View style={styles.submitErrorBanner}>
                <Icon name="alert" size={18} color={T.danger} />
                <Text style={styles.submitErrorText}>{submitError}</Text>
                <TouchableOpacity onPress={() => setSubmitError('')} hitSlop={8}>
                  <Icon name="x" size={16} color={T.danger} />
                </TouchableOpacity>
              </View>
            ) : null}

            {/* ============================================================
                STEP 1 — PRODUCT INFO
               ============================================================ */}
            {step === 0 && (
              <Card style={styles.stepCard}>
                <Text style={styles.cardSectionTitle}>1. Product Information</Text>

                {/* Read-only Product Type Chip */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Product Type (from your Business Profile)</Text>
                  <View style={[styles.readOnlyTypePill, { backgroundColor: aqua ? '#CCFBF1' : '#E0F2FE' }]}>
                    <Text style={[styles.readOnlyTypeText, { color: aqua ? '#0F766E' : T.navy }]}>
                      {aqua ? '🦐 Aqua Food (Inland & Farmed)' : '🐟 Sea Food (Marine & Coastal)'}
                    </Text>
                    <Icon name="shield" size={14} color={aqua ? '#0F766E' : T.navy} />
                  </View>
                </View>

                {/* Category Picker */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Category *</Text>
                  <TouchableOpacity
                    style={[styles.pickerBtn, Boolean(errors.categoryId) && styles.inputError]}
                    onPress={() => setShowCatSheet(true)}
                  >
                    <Text style={[styles.pickerBtnText, !selectedCategoryName && { color: T.text3 }]}>
                      {selectedCategoryName || 'Select category'}
                    </Text>
                    <Icon name="chevronD" size={16} color={T.text2} />
                  </TouchableOpacity>
                  {errors.categoryId ? <Text style={styles.errText}>{errors.categoryId}</Text> : null}
                </View>

                {/* Subcategory Picker */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Subcategory (Variety) *</Text>
                  <TouchableOpacity
                    style={[
                      styles.pickerBtn,
                      !categoryId && { opacity: 0.5 },
                      Boolean(errors.subcategoryId) && styles.inputError,
                    ]}
                    disabled={!categoryId || loadingSubcategories}
                    onPress={() => setShowSubSheet(true)}
                  >
                    <Text style={[styles.pickerBtnText, !selectedSubcategoryName && { color: T.text3 }]}>
                      {loadingSubcategories
                        ? 'Loading subcategories…'
                        : selectedSubcategoryName ||
                          (categoryId ? 'Select subcategory' : 'Select category first')}
                    </Text>
                    {loadingSubcategories ? (
                      <ActivityIndicator size="small" color={T.navy} />
                    ) : (
                      <Icon name="chevronD" size={16} color={T.text2} />
                    )}
                  </TouchableOpacity>
                  {errors.subcategoryId ? <Text style={styles.errText}>{errors.subcategoryId}</Text> : null}
                </View>

                {/* Product / Listing Name */}
                <View style={styles.fieldGroup}>
                  <Input
                    label="Product / Listing Name *"
                    value={name}
                    onChangeText={setName}
                    placeholder={aqua ? 'e.g. Fresh Vannamei Shrimp 40 Count' : 'e.g. Silver Pomfret — Fresh Catch'}
                    maxLength={120}
                  />
                  <Text style={styles.charCount}>{name.trim().length}/120 chars (min 3)</Text>
                  {errors.name ? <Text style={styles.errText}>{errors.name}</Text> : null}
                </View>

                {/* Description */}
                <View style={styles.fieldGroup}>
                  <Input
                    label="Description & Sourcing Details *"
                    value={description}
                    onChangeText={setDescription}
                    placeholder={
                      aqua
                        ? 'Provide specifications, harvest time, pond/farm details, and storage conditions…'
                        : 'Provide specifications, catching time, storage conditions, and port details…'
                    }
                    multiline
                    numberOfLines={3}
                    maxLength={2000}
                  />
                  <Text style={styles.charCount}>{description.length}/2000 chars</Text>
                  {errors.description ? <Text style={styles.errText}>{errors.description}</Text> : null}
                </View>
              </Card>
            )}

            {/* ============================================================
                STEP 2 — PRICING & SPECS
               ============================================================ */}
            {step === 1 && (
              <Card style={styles.stepCard}>
                <Text style={styles.cardSectionTitle}>2. Pricing & Specifications</Text>

                {/* Quantity + UOM */}
                <View style={styles.fieldGroup}>
                  <Input
                    label="Total Available Quantity *"
                    value={quantity}
                    onChangeText={setQuantity}
                    placeholder="e.g. 500"
                    keyboardType="decimal-pad"
                  />
                  {errors.quantity ? <Text style={styles.errText}>{errors.quantity}</Text> : null}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Unit of Measure (UOM) *</Text>
                  <View style={styles.chipRow}>
                    {UOM_OPTIONS.map(opt => {
                      const active = uom === opt.code;
                      return (
                        <TouchableOpacity
                          key={opt.code}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setUom(opt.code)}
                        >
                          <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Asking Price + Live Total Value */}
                <View style={styles.fieldGroup}>
                  <Input
                    label={`Asking Price per ${uom} (₹) *`}
                    value={askingPrice}
                    onChangeText={setAskingPrice}
                    placeholder="e.g. 320"
                    keyboardType="decimal-pad"
                  />
                  {errors.askingPrice ? <Text style={styles.errText}>{errors.askingPrice}</Text> : null}
                  {totalValue > 0 && (
                    <View style={styles.totalValueBanner}>
                      <Text style={styles.totalValueLabel}>Total listing value:</Text>
                      <Text style={styles.totalValueAmt}>
                        ₹{totalValue.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Freshness */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Freshness *</Text>
                  <View style={styles.chipRow}>
                    {FRESHNESS_OPTIONS.map(opt => {
                      const active = freshness === opt.code;
                      return (
                        <TouchableOpacity
                          key={opt.code}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setFreshness(opt.code)}
                        >
                          <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Grade */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Quality Grade *</Text>
                  <View style={styles.chipRow}>
                    {GRADE_OPTIONS.map(opt => {
                      const active = grade === opt.code;
                      return (
                        <TouchableOpacity
                          key={opt.code}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setGrade(opt.code)}
                        >
                          <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Coastal Port / Inland Aqua Farm */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>{supplyLocationLabel} *</Text>
                  <TouchableOpacity
                    style={[styles.pickerBtn, Boolean(errors.selectedLocation) && styles.inputError]}
                    onPress={() => setShowLocSheet(true)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                      <Icon name="mapPin" size={15} color={T.navy} />
                      <Text
                        style={[styles.pickerBtnText, !selectedLocation && { color: T.text3 }]}
                        numberOfLines={1}
                      >
                        {selectedLocation || `Select ${supplyLocationLabel}`}
                      </Text>
                    </View>
                    <Icon name="chevronD" size={16} color={T.text2} />
                  </TouchableOpacity>
                  {errors.selectedLocation ? (
                    <Text style={styles.errText}>{errors.selectedLocation}</Text>
                  ) : null}
                </View>

                {/* Dynamic Subcategory Specifications */}
                {loadingDimensions ? (
                  <ChipRowSkeleton count={4} height={36} />
                ) : dimensions.length > 0 ? (
                  <View style={styles.dynamicDimsSection}>
                    <Text style={styles.dynamicDimsHeader}>
                      {selectedSubcategoryName || 'Subcategory'} Specifications
                    </Text>
                    {dimensions.map(renderDimensionControl)}
                  </View>
                ) : null}
              </Card>
            )}

            {/* ============================================================
                STEP 3 — BIDDING RULES
               ============================================================ */}
            {step === 2 && (
              <Card style={styles.stepCard}>
                <Text style={styles.cardSectionTitle}>3. Sale Type & Bidding Rules</Text>

                {/* Sale Type Cards */}
                <Text style={styles.fieldLabel}>Sale Mode *</Text>
                <View style={{ gap: 10, marginBottom: 14 }}>
                  <TouchableOpacity
                    style={[styles.saleModeCard, saleType === 'Bid' && styles.saleModeCardActive]}
                    activeOpacity={0.85}
                    onPress={() => setSaleType('Bid')}
                  >
                    <View style={styles.saleModeIconWrap}>
                      <Icon name="gavel" size={20} color={saleType === 'Bid' ? '#fff' : T.navy} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.saleModeTitle}>Open for Bids</Text>
                      <Text style={styles.saleModeDesc}>
                        Buyers place competitive bids and negotiate price & quantity with you.
                      </Text>
                    </View>
                    <View style={[styles.radioOuter, saleType === 'Bid' && styles.radioOuterActive]}>
                      {saleType === 'Bid' && <View style={styles.radioInner} />}
                    </View>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.saleModeCard, saleType === 'DirectSale' && styles.saleModeCardActive]}
                    activeOpacity={0.85}
                    onPress={() => setSaleType('DirectSale')}
                  >
                    <View style={styles.saleModeIconWrap}>
                      <Icon name="checkCircle" size={20} color={saleType === 'DirectSale' ? '#fff' : T.navy} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.saleModeTitle}>Direct Sale (Fixed Price)</Text>
                      <Text style={styles.saleModeDesc}>
                        Buyers can purchase immediately at your asking price (₹{askingPrice || '0'}/{uom}) or send bids.
                      </Text>
                    </View>
                    <View style={[styles.radioOuter, saleType === 'DirectSale' && styles.radioOuterActive]}>
                      {saleType === 'DirectSale' && <View style={styles.radioInner} />}
                    </View>
                  </TouchableOpacity>
                </View>

                {/* Allow Partial Bids Toggle */}
                <View style={styles.fieldGroup}>
                  <TouchableOpacity
                    style={styles.toggleCard}
                    activeOpacity={0.85}
                    onPress={() => setAllowPartialBids(prev => !prev)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.saleModeTitle}>Allow Partial Quantity Bids</Text>
                      <Text style={styles.saleModeDesc}>
                        {allowPartialBids
                          ? 'Buyers can bid for part of your total stock.'
                          : `Buyers must bid for the full quantity (${quantity || '0'} ${uom}).`}
                      </Text>
                    </View>
                    <View style={[styles.switchPill, allowPartialBids && styles.switchPillOn]}>
                      <Text style={styles.switchPillText}>{allowPartialBids ? 'ON' : 'OFF'}</Text>
                    </View>
                  </TouchableOpacity>
                </View>

                {/* Minimum Bid Quantity (when allowPartialBids = true) */}
                {allowPartialBids && (
                  <View style={styles.fieldGroup}>
                    <Input
                      label={`Minimum Bid Quantity (${uom}) *`}
                      value={minBidQuantity}
                      onChangeText={setMinBidQuantity}
                      placeholder={`e.g. ${Math.max(1, Math.round((parseFloat(quantity) || 100) * 0.1))}`}
                      keyboardType="decimal-pad"
                    />
                    <Text style={styles.charCount}>
                      Greater than 0 and ≤ total quantity ({quantity || '0'} {uom}).
                    </Text>
                    {errors.minBidQuantity ? (
                      <Text style={styles.errText}>{errors.minBidQuantity}</Text>
                    ) : null}
                  </View>
                )}

                {/* Listing Validity */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Listing Validity Window *</Text>
                  <View style={styles.chipRow}>
                    {VALIDITY_OPTIONS.map(hrs => {
                      const active = validityHours === hrs;
                      return (
                        <TouchableOpacity
                          key={hrs}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setValidityHours(hrs)}
                        >
                          <Text style={[styles.choiceChipText, active && styles.choiceChipTextActive]}>
                            {hrs}h
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  <Text style={styles.charCount}>
                    Countdown starts once an admin approves your listing and it goes Live.
                  </Text>
                </View>
              </Card>
            )}

            {/* ============================================================
                STEP 4 — PHOTOS & SUBMIT
               ============================================================ */}
            {step === 3 && (
              <>
                <Card style={styles.stepCard}>
                  <View style={styles.photoHeaderRow}>
                    <View>
                      <Text style={styles.cardSectionTitle}>4. Product Photos (Optional)</Text>
                      <Text style={styles.charCount}>
                        Up to 5 photos (JPEG, PNG, WebP · max 10 MB each). Tap ★ to set primary cover photo.
                      </Text>
                    </View>
                    <Text style={styles.photoCountBadge}>{photos.length}/5</Text>
                  </View>

                  <View style={styles.photoActionRow}>
                    <TouchableOpacity
                      style={styles.photoActionBtn}
                      onPress={captureFromCamera}
                      disabled={photos.length >= 5}
                    >
                      <Icon name="camera" size={16} color={T.navy} />
                      <Text style={styles.photoActionBtnText}>Camera</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.photoActionBtn}
                      onPress={pickFromGallery}
                      disabled={photos.length >= 5}
                    >
                      <Icon name="plus" size={16} color={T.navy} />
                      <Text style={styles.photoActionBtnText}>Gallery</Text>
                    </TouchableOpacity>
                  </View>

                  {photos.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.photoRow}
                    >
                      {photos.map(p => (
                        <View key={p.id} style={[styles.photoTile, p.isPrimary && styles.photoTilePrimary]}>
                          <Image source={{ uri: p.uri }} style={styles.photoImg} />
                          <TouchableOpacity
                            style={[styles.starBtn, p.isPrimary && styles.starBtnActive]}
                            onPress={() => setPrimaryPhoto(p.id)}
                          >
                            <Text style={styles.starBtnText}>{p.isPrimary ? '★ Cover' : '☆'}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.removePhotoBtn}
                            onPress={() => removePhoto(p)}
                          >
                            <Text style={styles.removePhotoText}>✕</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </ScrollView>
                  )}
                </Card>

                {/* Summary Review Card (§5 Step 4.2) */}
                <Card style={styles.stepCard}>
                  <Text style={styles.cardSectionTitle}>Listing Summary Review</Text>
                  {[
                    ['Product Type', productTypeLabel],
                    ['Category', `${selectedCategoryName} → ${selectedSubcategoryName}`],
                    ['Product Name', name.trim()],
                    ['Quantity & UOM', `${quantity} ${uom}`],
                    ['Asking Price', `₹${Number(askingPrice || 0).toLocaleString('en-IN')}/${uom}`],
                    ['Total Value', `₹${totalValue.toLocaleString('en-IN')}`],
                    ['Freshness & Grade', `${freshness} · Grade ${grade}`],
                    [supplyLocationLabel, selectedLocation],
                    ['Sale Mode', saleType === 'DirectSale' ? 'Direct Sale (Fixed Price)' : 'Open for Bids'],
                    [
                      'Partial Bids',
                      allowPartialBids
                        ? minBidQuantity
                          ? `Allowed (Min ${minBidQuantity} ${uom})`
                          : 'Allowed'
                        : 'Full quantity only',
                    ],
                    ['Validity Window', `${validityHours} hours`],
                    ['Photos Attached', `${photos.length} photo${photos.length === 1 ? '' : 's'}`],
                  ].map(([k, v], idx) => (
                    <View key={k} style={[styles.summaryRow, idx > 0 && styles.summaryRowBorder]}>
                      <Text style={styles.summaryKey}>{k}</Text>
                      <Text style={styles.summaryVal}>{v}</Text>
                    </View>
                  ))}
                </Card>
              </>
            )}
          </ScrollView>

          {/* Bottom Step Navigation / Submit Bar (hidden while typing to maximize form height) */}
          {!keyboardVisible && (
            <View style={styles.bottomBar}>
              {step < 3 ? (
                <>
                  <TouchableOpacity
                    onPress={handleBack}
                    style={styles.footerSecondaryBtn}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.footerSecondaryText}>
                      {step === 0 ? 'Cancel' : '← Back'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleNext}
                    style={styles.footerPrimaryWrap}
                    activeOpacity={0.88}
                  >
                    <LinearGradient
                      colors={['#FFA000', '#E58E00']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.footerPrimaryGrad}
                    >
                      <Text style={styles.footerPrimaryText}>Next Step →</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    disabled={submitting}
                    onPress={() => handleSaveOrSubmit('draft')}
                    style={[styles.footerSecondaryBtn, submitting && { opacity: 0.6 }]}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.footerSecondaryText}>
                      {submitting && submitAction === 'draft' ? 'Saving…' : 'Save Draft'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={submitting}
                    onPress={() => handleSaveOrSubmit('submit')}
                    style={[styles.footerPrimaryWrap, submitting && { opacity: 0.6 }]}
                    activeOpacity={0.88}
                  >
                    <LinearGradient
                      colors={['#0A3A82', '#144FA4']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.footerPrimaryGrad}
                    >
                      <Icon name="shield" size={15} color="#FFFFFF" />
                      <Text style={styles.footerPrimaryText}>
                        {submitting && submitAction === 'submit'
                          ? 'Submitting…'
                          : 'Submit for Approval'}
                      </Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      )}

      {/* Category Bottom Sheet */}
      <Modal
        visible={showCatSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowCatSheet(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setShowCatSheet(false)} />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select {productTypeLabel} Category</Text>
              <TouchableOpacity onPress={() => setShowCatSheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            {loadingCategories && categories.length === 0 ? (
              <PickerListSkeleton count={6} />
            ) : categories.length === 0 ? (
              <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
                <Text style={styles.charCount}>No categories found.</Text>
                <Button label="Retry" variant="secondary" onPress={loadCategories} />
              </View>
            ) : (
              <FlatList
                data={categories}
                keyExtractor={c => c.id}
                renderItem={({ item }) => {
                  const active = sameGuid(item.id, categoryId);
                  return (
                    <TouchableOpacity
                      style={[styles.sheetOption, active && styles.sheetOptionActive]}
                      onPress={() => {
                        if (!sameGuid(item.id, categoryId)) {
                          const nextSubs = item.subcategories || [];
                          setCategoryId(item.id);
                          setSubcategories(nextSubs);
                          setSubcategoryId(nextSubs.length > 0 ? nextSubs[0].id : '');
                          setDimensions([]);
                          setDimensionValues({});
                        }
                        setShowCatSheet(false);
                      }}
                    >
                      <Text style={[styles.sheetOptionText, active && styles.sheetOptionTextActive]}>
                        {item.name}
                      </Text>
                      {active && <Icon name="check" size={16} color={T.navy} />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Subcategory Bottom Sheet */}
      <Modal
        visible={showSubSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowSubSheet(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setShowSubSheet(false)} />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Subcategory</Text>
              <TouchableOpacity onPress={() => setShowSubSheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            {loadingSubcategories ? (
              <PickerListSkeleton count={5} />
            ) : subcategories.length === 0 ? (
              <View style={{ padding: 24, alignItems: 'center', gap: 10 }}>
                <Text style={styles.charCount}>
                  No subcategories loaded for {selectedCategoryName || 'this category'}.
                </Text>
                <Button
                  label="Reload Subcategories"
                  variant="secondary"
                  onPress={() => loadSubcategoriesForSelectedCategory(categoryId)}
                />
              </View>
            ) : (
              <FlatList
                data={subcategories}
                keyExtractor={s => s.id}
                renderItem={({ item }) => {
                  const active = sameGuid(item.id, subcategoryId);
                  return (
                    <TouchableOpacity
                      style={[styles.sheetOption, active && styles.sheetOptionActive]}
                      onPress={() => {
                        if (!sameGuid(item.id, subcategoryId)) {
                          setSubcategoryId(item.id);
                          setDimensionValues({});
                        }
                        setShowSubSheet(false);
                      }}
                    >
                      <Text style={[styles.sheetOptionText, active && styles.sheetOptionTextActive]}>
                        {item.name}
                      </Text>
                      {active && <Icon name="check" size={16} color={T.navy} />}
                    </TouchableOpacity>
                  );
                }}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* Supply Location (Port / Farm) Bottom Sheet */}
      <Modal
        visible={showLocSheet}
        transparent
        animationType="slide"
        onRequestClose={() => setShowLocSheet(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setShowLocSheet(false)} />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select {supplyLocationLabel}</Text>
              <TouchableOpacity onPress={() => setShowLocSheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={supplyLocations}
              keyExtractor={l => l.id}
              renderItem={({ item }) => {
                const active =
                  selectedLocation === item.name ||
                  selectedLocation === `${item.name}, ${item.districtName}`;
                return (
                  <TouchableOpacity
                    style={[styles.sheetOption, active && styles.sheetOptionActive]}
                    onPress={() => {
                      setSelectedLocation(item.name);
                      setShowLocSheet(false);
                    }}
                  >
                    <View>
                      <Text style={[styles.sheetOptionText, active && styles.sheetOptionTextActive]}>
                        {item.name}
                      </Text>
                      {item.districtName || item.stateName ? (
                        <Text style={styles.charCount}>
                          {[item.districtName, item.stateName].filter(Boolean).join(', ')}
                        </Text>
                      ) : null}
                    </View>
                    {active && <Icon name="check" size={16} color={T.navy} />}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Dynamic Dimension DropdownList Sheet */}
      <Modal
        visible={Boolean(activeDropdownDim)}
        transparent
        animationType="slide"
        onRequestClose={() => setActiveDropdownDim(null)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setActiveDropdownDim(null)}
          />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                Select {activeDropdownDim?.label || 'Option'}
              </Text>
              <TouchableOpacity onPress={() => setActiveDropdownDim(null)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={activeDropdownDim?.options || []}
              keyExtractor={o => o.id}
              renderItem={({ item }) => {
                const key = activeDropdownDim?.subcategoryDimensionId || '';
                const active = dimensionValues[key] === item.value;
                return (
                  <TouchableOpacity
                    style={[styles.sheetOption, active && styles.sheetOptionActive]}
                    onPress={() => {
                      if (key) {
                        setDimensionValues(prev => ({ ...prev, [key]: item.value }));
                      }
                      setActiveDropdownDim(null);
                    }}
                  >
                    <Text style={[styles.sheetOptionText, active && styles.sheetOptionTextActive]}>
                      {item.label}
                    </Text>
                    {active && <Icon name="check" size={16} color={T.navy} />}
                  </TouchableOpacity>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F1F5F9' },
  wizardCrest: {
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 10,
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  wizardCrestCompact: {
    paddingBottom: 10,
    gap: 7,
  },
  crestTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
  backGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crestEyebrow: { fontSize: 9.5, fontWeight: '900', color: '#FCD34D', letterSpacing: 0.9 },
  crestTitle: { fontSize: 19, fontWeight: '900', color: '#FFFFFF', letterSpacing: -0.2 },
  stepPill: {
    backgroundColor: T.amber,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  stepPillText: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  doneKbPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  doneKbPillText: { fontSize: 11.5, fontWeight: '900', color: T.navy },
  draftSavedBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(34,197,94,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(134,239,172,0.5)',
  },
  draftSavedBadgeText: { fontSize: 10, fontWeight: '800', color: '#DCFCE7' },
  stepDotsRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
  stepBar: { flex: 1, height: 4, borderRadius: 2 },
  stepBarActive: { backgroundColor: '#FCD34D' },
  stepBarInactive: { backgroundColor: 'rgba(255,255,255,0.2)' },
  stepPillsScroll: { paddingHorizontal: 16, gap: 7 },
  stepChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5.5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  stepChipDone: { backgroundColor: 'rgba(34,197,94,0.2)', borderColor: 'rgba(134,239,172,0.45)' },
  stepChipCurrent: { backgroundColor: '#FFFFFF', borderColor: '#FFFFFF' },
  stepChipNum: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepChipNumDone: { backgroundColor: '#16A34A' },
  stepChipNumCurrent: { backgroundColor: T.navy },
  stepChipNumText: { fontSize: 10, fontWeight: '900', color: 'rgba(255,255,255,0.88)' },
  stepChipNumTextCurrent: { color: '#FFFFFF' },
  stepChipLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.8)' },
  stepChipLabelDone: { color: '#DCFCE7', fontWeight: '800' },
  stepChipLabelCurrent: { color: T.navy, fontWeight: '900' },

  blockingWrap: { flex: 1, justifyContent: 'center', padding: 20 },
  blockingCard: { padding: 22, alignItems: 'center', gap: 12 },
  blockingIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: `${T.danger}15`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockingTitle: { fontSize: 17, fontWeight: '900', color: T.text1, textAlign: 'center' },
  blockingBody: { fontSize: 13, color: T.text2, textAlign: 'center', lineHeight: 19 },
  blockingActions: { flexDirection: 'row', gap: 10, width: '100%', marginTop: 8 },

  scrollContent: { padding: 16, paddingBottom: 32, gap: 14 },
  stepCard: { padding: 16, gap: 14 },
  cardSectionTitle: { fontSize: 16, fontWeight: '900', color: T.text1 },

  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: T.text2 },
  readOnlyTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
  },
  readOnlyTypeText: { fontSize: 13, fontWeight: '800' },

  pickerBtn: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBtnText: { fontSize: 14, fontWeight: '600', color: T.text1 },
  inputError: { borderColor: T.danger },
  errText: { fontSize: 11, fontWeight: '700', color: T.danger, marginTop: 2 },
  charCount: { fontSize: 11, color: T.text3, fontWeight: '500' },

  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  choiceChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  choiceChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  choiceChipTextActive: { color: '#fff', fontWeight: '800' },

  totalValueBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: `${T.green}12`,
    borderWidth: 1,
    borderColor: `${T.green}30`,
    marginTop: 4,
  },
  totalValueLabel: { fontSize: 12, fontWeight: '700', color: T.green },
  totalValueAmt: { fontSize: 16, fontWeight: '900', color: T.green, fontVariant: ['tabular-nums'] },

  dimLoadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  dynamicDimsSection: {
    marginTop: 6,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: T.hairline,
    gap: 12,
  },
  dynamicDimsHeader: {
    fontSize: 13,
    fontWeight: '800',
    color: T.navy,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  dimBlock: { gap: 6 },

  radioListWrap: { gap: 6 },
  radioListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 10,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  radioListRowActive: { backgroundColor: `${T.navy}08`, borderColor: T.navy },
  radioListLabel: { fontSize: 13, fontWeight: '600', color: T.text1 },
  radioListLabelActive: { fontWeight: '800', color: T.navy },

  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: T.text3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: T.navy },
  radioInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: T.navy },

  checkboxBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxActive: { backgroundColor: T.navy, borderColor: T.navy },

  uploadSpecBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: T.navy,
    backgroundColor: `${T.navy}06`,
  },
  uploadSpecBtnText: { fontSize: 13, fontWeight: '700', color: T.navy, flex: 1 },

  saleModeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
  },
  saleModeCardActive: { borderColor: T.navy, backgroundColor: `${T.navy}08` },
  saleModeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: T.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saleModeTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  saleModeDesc: { fontSize: 12, color: T.text2, marginTop: 2, lineHeight: 17 },

  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: T.bg,
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  switchPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: T.cardBorder,
  },
  switchPillOn: { backgroundColor: T.green },
  switchPillText: { fontSize: 11, fontWeight: '800', color: '#fff' },

  photoHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  photoCountBadge: { fontSize: 12, fontWeight: '800', color: T.navy },
  photoActionRow: { flexDirection: 'row', gap: 10 },
  photoActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: `${T.navy}06`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  photoActionBtnText: { fontSize: 13, fontWeight: '800', color: T.navy },
  photoRow: { gap: 10, paddingTop: 6 },
  photoTile: {
    width: 110,
    height: 110,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    position: 'relative',
  },
  photoTilePrimary: { borderColor: T.amber, borderWidth: 2 },
  photoImg: { width: '100%', height: '100%' },
  starBtn: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  starBtnActive: { backgroundColor: T.amber },
  starBtnText: { fontSize: 10, fontWeight: '800', color: '#fff' },
  removePhotoBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removePhotoText: { fontSize: 11, fontWeight: '900', color: '#fff' },

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 12 },
  summaryRowBorder: { borderTopWidth: 1, borderTopColor: T.hairline },
  summaryKey: { fontSize: 12, color: T.text3, fontWeight: '600' },
  summaryVal: { fontSize: 13, color: T.text1, fontWeight: '800', flex: 1, textAlign: 'right' },

  submitErrorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
  },
  submitErrorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: T.danger,
    lineHeight: 18,
  },

  bottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#0A1D37',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 6,
  },
  footerSecondaryBtn: {
    flex: 1,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerSecondaryText: { fontSize: 14, fontWeight: '800', color: T.navy },
  footerPrimaryWrap: {
    flex: 1.5,
    borderRadius: 14,
    overflow: 'hidden',
  },
  footerPrimaryGrad: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  footerPrimaryText: { fontSize: 14.5, fontWeight: '900', color: '#FFFFFF' },

  sheetOverlay: { flex: 1, backgroundColor: 'rgba(10, 29, 55, 0.52)', justifyContent: 'flex-end' },
  sheetBox: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '72%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.hairline,
    marginBottom: 8,
  },
  sheetTitle: { fontSize: 16, fontWeight: '800', color: T.text1 },
  sheetOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  sheetOptionActive: { backgroundColor: `${T.navy}08` },
  sheetOptionText: { fontSize: 14, fontWeight: '600', color: T.text1 },
  sheetOptionTextActive: { fontWeight: '800', color: T.navy },
});
