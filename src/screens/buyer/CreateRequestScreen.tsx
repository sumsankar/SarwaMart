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
import { AppBar } from '../../components/ui/AppBar';
import { Header } from '../../components/ui/Header';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { Icon } from '../../components/ui/Icon';
import { FormScreenSkeleton } from '../../components/ui/Skeleton';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { T } from '../../constants/tokens';
import { useT } from '../../i18n';
import { useAppStore } from '../../store/appStore';
import {
  BuyerOperatingDistrict,
  BuyerOperatingState,
  CreateOrUpdateBuyerRequestPayload,
  RequestDeliveryPref,
  RequestUom,
  RequestValidityHours,
  createBuyerRequest,
  deleteBuyerRequestImage,
  fetchBuyerCategoriesWithSubcategories,
  fetchBuyerFootprintWithFallback,
  getBuyerProductTypeLabel,
  getBuyerRequestDetail,
  getEffectiveRequestStatus,
  isBuyerAqua,
  submitBuyerRequest,
  updateBuyerRequest,
  uploadBuyerRequestImages,
} from '../../services/buyerService';
import {
  SellerCategoryItem,
  SellerSubcategoryItem,
  extractEntityId,
  fetchSubcategoriesForCategory,
} from '../../services/sellerService';
import { sameGuid } from '../../services/registrationService';

type Nav = NativeStackNavigationProp<RootStackParams>;

const STEP_TITLES = [
  'What do you need',
  'Quantity, price, sourcing',
  'Terms, photos, submit',
];

const UOM_OPTIONS: { code: RequestUom; label: string }[] = [
  { code: 'kg', label: 'Kilograms (kg)' },
  { code: 'ton', label: 'Tons (ton)' },
  { code: 'box', label: 'Boxes (box)' },
];

const DELIVERY_OPTIONS: { code: RequestDeliveryPref; label: string }[] = [
  { code: 'Either', label: 'Either (pickup or delivery)' },
  { code: 'Pickup', label: 'Buyer will pick up' },
  { code: 'Delivery', label: 'Seller must deliver' },
];

const VALIDITY_OPTIONS: RequestValidityHours[] = [12, 24, 36, 48, 60, 72];

interface PhotoEntry {
  id: string;
  uri: string;
  name?: string;
  base64?: string;
  isPrimary: boolean;
  isServerPhoto?: boolean;
  serverImageId?: string;
}

export const CreateRequestScreen: React.FC = () => {
  const nav = useNavigation<Nav>();
  const route = useRoute<any>();
  const tr = useT();
  const { showToast, apiBaseUrl, token, user, fetchUserProfile, setSelectedRequest } = useAppStore();

  const mode: 'create' | 'edit' | 'duplicate' = route.params?.mode || 'create';
  const routeRequestId: string | undefined = route.params?.requestId;
  const initialRequest: any = route.params?.initialRequest;

  const [step, setStep] = useState<number>(0); // 0..2
  const [loadingInit, setLoadingInit] = useState<boolean>(true);

  // Track created/edited request ID so retries never duplicate a request (§8)
  const [savedRequestId, setSavedRequestId] = useState<string | null>(
    mode === 'edit' && routeRequestId ? String(routeRequestId) : null
  );
  const [originalStatus, setOriginalStatus] = useState<string>(
    initialRequest ? getEffectiveRequestStatus(initialRequest) : 'Draft'
  );

  // Master data
  const [categories, setCategories] = useState<SellerCategoryItem[]>([]);
  const [subcategories, setSubcategories] = useState<SellerSubcategoryItem[]>([]);
  const [operatingStates, setOperatingStates] = useState<BuyerOperatingState[]>([]);
  const [operatingDistricts, setOperatingDistricts] = useState<BuyerOperatingDistrict[]>([]);
  const [loadingSubs, setLoadingSubs] = useState<boolean>(false);

  // Step 1 fields (§8)
  const [categoryId, setCategoryId] = useState<string>('');
  const [subcategoryId, setSubcategoryId] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  // Step 2 fields (§8)
  const [quantity, setQuantity] = useState<string>('');
  const [uom, setUom] = useState<RequestUom>('kg');
  const [expectedPricePerUnit, setExpectedPricePerUnit] = useState<string>('');
  const [deliveryPref, setDeliveryPref] = useState<RequestDeliveryPref>('Either');
  const [selectedStateIds, setSelectedStateIds] = useState<string[]>([]);
  const [selectedDistrictIds, setSelectedDistrictIds] = useState<string[]>([]);

  // Step 3 fields (§8)
  const [allowPartialFill, setAllowPartialFill] = useState<boolean>(true);
  const [minProposalQuantity, setMinProposalQuantity] = useState<string>('20');
  const [openToCounter, setOpenToCounter] = useState<boolean>(true);
  const [validityHours, setValidityHours] = useState<RequestValidityHours>(24);
  const [photos, setPhotos] = useState<PhotoEntry[]>([]);
  const [deletedServerImageIds, setDeletedServerImageIds] = useState<string[]>([]);
  const [uploadedLocalPhotoIds, setUploadedLocalPhotoIds] = useState<string[]>([]);

  // Modals & submission state
  const [showCatSheet, setShowCatSheet] = useState<boolean>(false);
  const [showSubSheet, setShowSubSheet] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitAction, setSubmitAction] = useState<'draft' | 'submit' | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string>('');

  const aqua = isBuyerAqua(user);
  const productTypeLabel = getBuyerProductTypeLabel(user);

  const loadMasterData = useCallback(async () => {
    setLoadingInit(true);
    try {
      await fetchUserProfile();
      const latestUser = useAppStore.getState().user || user;

      const [cats, footprint] = await Promise.all([
        fetchBuyerCategoriesWithSubcategories(token, apiBaseUrl, latestUser),
        fetchBuyerFootprintWithFallback(token, apiBaseUrl, latestUser),
      ]);

      if (cats.length > 0) {
        setCategories(cats);
        setCategoryId(prev => prev || cats[0].id);
      }

      setOperatingStates(footprint.states);
      setOperatingDistricts(footprint.districts);

      // Preselect state when buyer has only one (§8 Step 2)
      if (footprint.states.length === 1) {
        const onlyStateId = footprint.states[0].id;
        setSelectedStateIds(prev => (prev.length > 0 ? prev : [onlyStateId]));
      }
    } catch (e) {
      console.warn('[CreateRequestScreen] loadMasterData error:', e);
    } finally {
      setLoadingInit(false);
    }
  }, [fetchUserProfile, token, apiBaseUrl, user]);

  useEffect(() => {
    loadMasterData();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Load subcategories when categoryId changes (§8 Step 1: first one is preselected)
  useEffect(() => {
    if (!categoryId) {
      setSubcategories([]);
      return;
    }
    const cat = categories.find(c => sameGuid(c.id, categoryId));
    if (cat?.subcategories && cat.subcategories.length > 0) {
      const subs = cat.subcategories;
      setSubcategories(subs);
      setSubcategoryId(prev =>
        prev && subs.some(s => sameGuid(s.id, prev)) ? prev : subs[0].id
      );
      return;
    }

    setLoadingSubs(true);
    fetchSubcategoriesForCategory(token, apiBaseUrl, categoryId, categories, user)
      .then(subs => {
        setSubcategories(subs);
        if (subs.length > 0) {
          setSubcategoryId(prev =>
            prev && subs.some(s => sameGuid(s.id, prev)) ? prev : subs[0].id
          );
        }
      })
      .finally(() => setLoadingSubs(false));
  }, [categoryId, categories]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hydrate fields in Edit or Duplicate mode (§8)
  useEffect(() => {
    const hydrate = (src: any) => {
      if (!src) return;
      setOriginalStatus(getEffectiveRequestStatus(src));

      if (src.categoryId) {
        const savedCatId = String(src.categoryId);
        setCategoryId(savedCatId);
        // Edit mode rule (§8): If the request's saved category is no longer in my mapping, keep it in the picker
        setCategories(prev => {
          if (prev.length > 0 && !prev.some(c => sameGuid(c.id, savedCatId))) {
            return [
              ...prev,
              {
                id: savedCatId,
                name: String(src.categoryName || src.category || 'Saved Category'),
                subcategories: src.subcategoryId
                  ? [
                      {
                        id: String(src.subcategoryId),
                        name: String(src.subcategoryName || src.subcategory || 'Saved Variety'),
                        categoryId: savedCatId,
                      },
                    ]
                  : [],
              },
            ];
          }
          return prev;
        });
      }
      if (src.subcategoryId) setSubcategoryId(String(src.subcategoryId));
      if (src.name || src.productName || src.product) {
        setName(String(src.name || src.productName || src.product));
      }
      if (src.description || src.note) {
        setDescription(String(src.description || src.note));
      }
      if (src.quantity !== undefined) setQuantity(String(src.quantity));

      const rawUom = String(src.uom || 'kg').toLowerCase();
      if (rawUom.includes('ton')) setUom('ton');
      else if (rawUom.includes('box')) setUom('box');
      else setUom('kg');

      const price = src.expectedPricePerUnit ?? src.targetPrice;
      if (price !== undefined && price !== null && Number(price) > 0) {
        setExpectedPricePerUnit(String(price));
      }

      const rawDel = String(src.deliveryPref || src.deliveryPreference || 'Either');
      if (/pickup/i.test(rawDel)) setDeliveryPref('Pickup');
      else if (/deliver/i.test(rawDel)) setDeliveryPref('Delivery');
      else setDeliveryPref('Either');

      if (Array.isArray(src.operatingStateIds) && src.operatingStateIds.length > 0) {
        setSelectedStateIds(src.operatingStateIds.map(String));
      } else if (Array.isArray(src.operatingStates) && src.operatingStates.length > 0) {
        setSelectedStateIds(
          src.operatingStates.map((s: any) => String(s.id || s.stateId || s))
        );
      }

      if (Array.isArray(src.operatingDistrictIds) && src.operatingDistrictIds.length > 0) {
        setSelectedDistrictIds(src.operatingDistrictIds.map(String));
      } else if (Array.isArray(src.operatingDistricts) && src.operatingDistricts.length > 0) {
        setSelectedDistrictIds(
          src.operatingDistricts.map((d: any) => String(d.id || d.districtId || d))
        );
      }

      setAllowPartialFill(
        src.allowPartialFill !== undefined ? Boolean(src.allowPartialFill) : true
      );
      if (src.minProposalQuantity !== undefined && src.minProposalQuantity !== null) {
        setMinProposalQuantity(String(src.minProposalQuantity));
      }
      setOpenToCounter(
        src.openToCounter !== undefined ? Boolean(src.openToCounter) : true
      );

      const vh = Number(src.validityHours || 24);
      if ([12, 24, 36, 48, 60, 72].includes(vh)) {
        setValidityHours(vh as RequestValidityHours);
      }

      if (mode === 'edit' && Array.isArray(src.images)) {
        const srvPhotos: PhotoEntry[] = src.images
          .map((im: any, idx: number) => ({
            id: `srv_${im.id || idx}`,
            uri: im.url || im.imageUrl || im.thumbnailUrl || '',
            isPrimary: Boolean(im.isPrimary) || idx === 0,
            isServerPhoto: true,
            serverImageId: String(im.id || im.imageId || idx),
          }))
          .filter((p: PhotoEntry) => p.uri.length > 0);
        setPhotos(srvPhotos);
      }
    };

    if (initialRequest) hydrate(initialRequest);
    if (routeRequestId) {
      getBuyerRequestDetail(token, apiBaseUrl, routeRequestId)
        .then(full => hydrate(full))
        .catch(() => {});
    }
  }, [routeRequestId]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedCategoryName = useMemo(
    () => categories.find(c => sameGuid(c.id, categoryId))?.name || '',
    [categories, categoryId]
  );

  const selectedSubcategoryName = useMemo(
    () => subcategories.find(s => sameGuid(s.id, subcategoryId))?.name || '',
    [subcategories, subcategoryId]
  );

  const districtsForChosenStates = useMemo(() => {
    if (selectedStateIds.length === 0) return [];
    return operatingDistricts.filter(
      d => !d.stateId || selectedStateIds.some(stId => sameGuid(stId, d.stateId))
    );
  }, [operatingDistricts, selectedStateIds]);

  const toggleState = (stateId: string) => {
    setSelectedStateIds(prev => {
      const exists = prev.some(id => sameGuid(id, stateId));
      const next = exists
        ? prev.filter(id => !sameGuid(id, stateId))
        : [...prev, stateId];

      // Drop districts whose state was deselected (§8 Step 2)
      setSelectedDistrictIds(currDists =>
        currDists.filter(dId => {
          const dist = operatingDistricts.find(od => sameGuid(od.id, dId));
          return !dist?.stateId || next.some(stId => sameGuid(stId, dist.stateId));
        })
      );

      return next;
    });
  };

  const toggleDistrict = (districtId: string) => {
    setSelectedDistrictIds(prev => {
      const exists = prev.some(id => sameGuid(id, districtId));
      return exists
        ? prev.filter(id => !sameGuid(id, districtId))
        : [...prev, districtId];
    });
  };

  // Validate current step (§8)
  const validateStep = (targetStep: number): boolean => {
    const nextErrors: Record<string, string> = {};

    if (targetStep === 0) {
      if (!categoryId || (subcategories.length > 0 && !subcategoryId)) {
        nextErrors.category = 'Product category and subcategory are required.';
      }
      if (!name.trim()) {
        nextErrors.name = 'Procurement title is required.';
      } else if (name.trim().length > 200) {
        nextErrors.name = 'Procurement title cannot exceed 200 characters.';
      }
      if (!description.trim()) {
        nextErrors.description = 'Requirements & quality specs are required.';
      } else if (description.length > 2000) {
        nextErrors.description = 'Requirements & quality specs cannot exceed 2000 characters.';
      }
    } else if (targetStep === 1) {
      const q = parseFloat(quantity);
      if (isNaN(q) || q <= 0) {
        nextErrors.quantity = 'Quantity needed must be a positive number greater than 0.';
      }
      if (expectedPricePerUnit.trim().length > 0) {
        const p = parseFloat(expectedPricePerUnit);
        if (isNaN(p) || p <= 0) {
          nextErrors.expectedPricePerUnit =
            'Target expected price must be a positive number greater than 0.';
        }
      }
      if (operatingStates.length > 0 && selectedStateIds.length === 0) {
        nextErrors.states = 'Please select at least one operating state.';
      }
      if (districtsForChosenStates.length > 0 && selectedDistrictIds.length === 0) {
        nextErrors.districts = 'Please select at least one operating district.';
      }
    } else if (targetStep === 2) {
      if (allowPartialFill) {
        const minQ = parseFloat(minProposalQuantity);
        const totalQ = parseFloat(quantity);
        if (isNaN(minQ) || minQ <= 0) {
          nextErrors.minProposalQuantity =
            'Minimum proposal quantity must be a positive number greater than 0.';
        } else if (!isNaN(totalQ) && minQ > totalQ) {
          nextErrors.minProposalQuantity =
            'Minimum proposal quantity cannot exceed the total quantity needed.';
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

  const handleContinue = () => {
    if (!validateStep(step)) return;
    if (step === 1 && allowPartialFill) {
      const totalQ = parseFloat(quantity);
      const currMin = parseFloat(minProposalQuantity);
      if (!isNaN(totalQ) && totalQ > 0 && (isNaN(currMin) || currMin > totalQ)) {
        setMinProposalQuantity(String(Math.min(20, totalQ)));
      }
    }
    if (step < 2) setStep(step + 1);
  };

  const handleBack = () => {
    if (step > 0) setStep(step - 1);
    else nav.goBack();
  };

  // Photo picker (§8 Step 3 — Bare RN)
  const pickFromGallery = async () => {
    if (photos.length >= 5) {
      showToast('Maximum 5 photos allowed.', 'error');
      return;
    }
    const res = await pickImagesFromGallery({
      selectionLimit: 5 - photos.length,
      quality: 0.7,
      includeBase64: true,
    });
    if (!res.canceled && res.assets.length) {
      setPhotos(prev => {
        const next = [...prev];
        res.assets.forEach((asset, idx) => {
          if (next.length < 5) {
            next.push({
              id: `loc_${Date.now()}_${idx}`,
              uri: asset.uri,
              name: asset.fileName || `req_${Date.now()}_${idx}.jpg`,
              base64: asset.base64 || undefined,
              isPrimary: next.length === 0,
            });
          }
        });
        return next;
      });
    }
  };

  const captureFromCamera = async () => {
    if (photos.length >= 5) {
      showToast('Maximum 5 photos allowed.', 'error');
      return;
    }
    const res = await captureImageFromCamera({
      quality: 0.7,
      includeBase64: true,
    });
    if (res.permissionDenied) {
      Alert.alert('Permission Required', 'Camera permission is required.');
      return;
    }
    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      setPhotos(prev => [
        ...prev,
        {
          id: `cam_${Date.now()}`,
          uri: asset.uri,
          name: asset.fileName || `cam_${Date.now()}.jpg`,
          base64: asset.base64 || undefined,
          isPrimary: prev.length === 0,
        },
      ]);
    }
  };

  const removePhoto = (photo: PhotoEntry) => {
    if (photo.isServerPhoto && photo.serverImageId) {
      setDeletedServerImageIds(prev => [...prev, photo.serverImageId!]);
    }
    setPhotos(prev => {
      const rem = prev.filter(p => p.id !== photo.id);
      if (rem.length > 0 && !rem.some(p => p.isPrimary)) {
        rem[0] = { ...rem[0], isPrimary: true };
      }
      return rem;
    });
  };

  const confirmAndSave = (action: 'draft' | 'submit') => {
    // Editing a Pending request with Save draft warns first (§8)
    if (
      mode === 'edit' &&
      action === 'draft' &&
      originalStatus === 'PendingApproval'
    ) {
      Alert.alert(
        'Move Back to Draft?',
        'Saving moves this request back to draft. Submit again to send it for approval.',
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Save draft',
            onPress: () => executeSaveOrSubmit('draft'),
          },
        ]
      );
      return;
    }
    executeSaveOrSubmit(action);
  };

  const executeSaveOrSubmit = async (action: 'draft' | 'submit') => {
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
    const numericQty = Number(parseFloat(quantity).toFixed(3));
    const numericExpectedPrice =
      expectedPricePerUnit.trim() && !isNaN(parseFloat(expectedPricePerUnit))
        ? Number(parseFloat(expectedPricePerUnit).toFixed(2))
        : null;
    const numericMinProp =
      allowPartialFill && minProposalQuantity.trim()
        ? Number(parseFloat(minProposalQuantity).toFixed(3))
        : null;

    const payload: CreateOrUpdateBuyerRequestPayload = {
      name: name.trim(),
      description: description.trim(),
      categoryId,
      subcategoryId,
      quantity: numericQty,
      uom,
      expectedPricePerUnit: numericExpectedPrice,
      deliveryPref,
      allowPartialFill,
      minProposalQuantity: numericMinProp,
      openToCounter,
      validityHours,
      operatingStateIds: selectedStateIds,
      operatingDistrictIds: selectedDistrictIds,
      categoryIconUrl: selectedCatObj?.iconUrl || undefined,
    };

    let currentId = savedRequestId;
    let failedPhase: 'photos' | 'submit' | null = null;

    try {
      // 1. Create or Update Request (§8)
      if (!currentId) {
        const created = await createBuyerRequest(token, apiBaseUrl, payload);
        currentId =
          extractEntityId(created) ||
          String(created?.requestId || created?.id || '');
        if (!currentId) {
          throw new Error('Request created, but server did not return a request ID.');
        }
        setSavedRequestId(currentId);
      } else {
        await updateBuyerRequest(token, apiBaseUrl, currentId, payload);
      }

      // 2. Upload new photos: POST /api/v1/requests/{id}/images
      const newLocalPhotos = photos.filter(
        p => !p.isServerPhoto && !uploadedLocalPhotoIds.includes(p.id)
      );
      if (newLocalPhotos.length > 0) {
        failedPhase = 'photos';
        await uploadBuyerRequestImages(token, apiBaseUrl, currentId, newLocalPhotos);
        setUploadedLocalPhotoIds(prev => [...prev, ...newLocalPhotos.map(p => p.id)]);
        failedPhase = null;
      }

      // 3. Delete removed photos: DELETE /api/v1/requests/{id}/images/{imageId}
      for (const imgId of deletedServerImageIds) {
        await deleteBuyerRequestImage(token, apiBaseUrl, currentId, imgId);
      }
      setDeletedServerImageIds([]);

      // 4. For Submit only: POST /api/v1/requests/{id}/submit
      if (action === 'submit') {
        failedPhase = 'submit';
        await submitBuyerRequest(token, apiBaseUrl, currentId);
        failedPhase = null;
      }

      showToast(
        mode === 'edit'
          ? 'Buyer request updated successfully!'
          : 'Buyer request created successfully!',
        'success'
      );

      setSelectedRequest({
        ...payload,
        id: currentId,
        status: action === 'submit' ? 'PendingApproval' : 'Draft',
      });
      nav.replace('MyRequestDetail', { requestId: currentId });
    } catch (err: any) {
      const errMsg = err?.message || 'Could not save request. Please try again.';
      // §8 Failure handling: if step 1 succeeded, request exists as Draft
      if (currentId) {
        const reason =
          failedPhase === 'photos'
            ? "photos couldn't be uploaded"
            : failedPhase === 'submit'
            ? "it couldn't be submitted"
            : errMsg;
        const partialMsg = `Your request was saved as a draft, but ${reason}. Open it from My Requests to try again.`;
        setSubmitError(partialMsg);
        showToast(partialMsg, 'error');
        Alert.alert('Saved as Draft', partialMsg, [
          {
            text: 'Open Request',
            onPress: () => {
              setSelectedRequest({ id: currentId, name: name.trim(), status: 'Draft' });
              nav.replace('MyRequestDetail', { requestId: currentId! });
            },
          },
        ]);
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

  // Preconditions (§8)
  const noCategoriesMapped = !loadingInit && categories.length === 0;
  const noStatesMapped = !loadingInit && operatingStates.length === 0;

  const screenTitle =
    mode === 'edit'
      ? 'Edit Requirement'
      : mode === 'duplicate'
      ? 'Duplicate Requirement'
      : `Post ${aqua ? 'Aquafood' : 'Seafood'} Order`;

  const { keyboardVisible, effectiveBottomInset, onContainerLayout } = useKeyboardInset();

  return (
    <View style={styles.container} onLayout={onContainerLayout}>
      <AppBar />

      {/* Curved Royal Marine Navy 3-Step Wizard Crest */}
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
              {tr('STEP')} {step + 1} / 3 · {tr(STEP_TITLES[step]).toUpperCase()}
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
          ) : (
            <View style={styles.stepPill}>
              <Text style={styles.stepPillText}>{step + 1} / 3</Text>
            </View>
          )}
        </View>

        <View style={styles.stepBarsRow}>
          {STEP_TITLES.map((t, idx) => (
            <View
              key={t}
              style={[
                styles.stepBar,
                idx <= step ? styles.stepBarActive : styles.stepBarInactive,
              ]}
            />
          ))}
        </View>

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

      {loadingInit ? (
        <ScrollView showsVerticalScrollIndicator={false}>
          <FormScreenSkeleton sections={2} />
        </ScrollView>
      ) : noCategoriesMapped || noStatesMapped ? (
        <View style={styles.blockingWrap}>
          <Card style={styles.blockingCard}>
            <View style={styles.blockingIconCircle}>
              <Icon name="alert" size={28} color={T.danger} />
            </View>
            <Text style={styles.blockingTitle}>Profile Setup Required</Text>
            <Text style={styles.blockingBody}>
              {noCategoriesMapped
                ? 'No categories are mapped to your account. Please contact your branch officer.'
                : 'Your operating states are not set up yet. Please contact your branch officer.'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
              <Button
                label="Call branch"
                onPress={() =>
                  Linking.openURL(`tel:${user?.branchPhone || '+911800123456'}`)
                }
                style={{ flex: 1 }}
              />
              <Button
                label="Refresh"
                variant="secondary"
                onPress={loadMasterData}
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
              styles.scroll,
              keyboardVisible && { paddingBottom: 48 },
            ]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {submitError ? (
              <View style={styles.errorBanner}>
                <Icon name="alert" size={16} color={T.danger} />
                <Text style={styles.errorBannerText}>{submitError}</Text>
                <TouchableOpacity onPress={() => setSubmitError('')}>
                  <Icon name="x" size={16} color={T.danger} />
                </TouchableOpacity>
              </View>
            ) : null}

            {/* ============================================================
                STEP 1: WHAT DO YOU NEED (§8)
               ============================================================ */}
            {step === 0 && (
              <Card style={styles.card}>
                <Text style={styles.sectionTitle}>1. What do you need</Text>

                {/* Category Picker */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Category *</Text>
                  <TouchableOpacity
                    style={[styles.pickerBtn, Boolean(errors.category) && styles.inputError]}
                    onPress={() => setShowCatSheet(true)}
                  >
                    <Text
                      style={[
                        styles.pickerBtnText,
                        !selectedCategoryName && { color: T.text3 },
                      ]}
                    >
                      {selectedCategoryName || 'Select category'}
                    </Text>
                    <Icon name="chevronD" size={16} color={T.text2} />
                  </TouchableOpacity>
                </View>

                {/* Subcategory Picker */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Variety (subcategory) *</Text>
                  <TouchableOpacity
                    style={[styles.pickerBtn, Boolean(errors.category) && styles.inputError]}
                    disabled={!categoryId || loadingSubs}
                    onPress={() => setShowSubSheet(true)}
                  >
                    <Text
                      style={[
                        styles.pickerBtnText,
                        !selectedSubcategoryName && { color: T.text3 },
                      ]}
                    >
                      {loadingSubs
                        ? 'Loading varieties…'
                        : selectedSubcategoryName || 'Select variety'}
                    </Text>
                    {loadingSubs ? (
                      <ActivityIndicator size="small" color={T.navy} />
                    ) : (
                      <Icon name="chevronD" size={16} color={T.text2} />
                    )}
                  </TouchableOpacity>
                  {errors.category ? (
                    <Text style={styles.errText}>{errors.category}</Text>
                  ) : null}
                </View>

                {/* Procurement Title */}
                <View style={styles.fieldGroup}>
                  <Input
                    label="Procurement title *"
                    value={name}
                    onChangeText={setName}
                    placeholder={
                      aqua
                        ? 'e.g. Vannamei 40 count, 2 tons weekly'
                        : 'e.g. Bulk White prawns procurement Kochi'
                    }
                    maxLength={200}
                  />
                  <Text style={styles.charCount}>{name.trim().length}/200</Text>
                  {errors.name ? <Text style={styles.errText}>{errors.name}</Text> : null}
                </View>

                {/* Requirements & quality specs */}
                <View style={styles.fieldGroup}>
                  <Input
                    label="Requirements & quality specs *"
                    value={description}
                    onChangeText={setDescription}
                    placeholder="Detail required grades, sizes, packing requirements..."
                    multiline
                    numberOfLines={4}
                    maxLength={2000}
                  />
                  <Text style={styles.charCount}>{description.length}/2000</Text>
                  {errors.description ? (
                    <Text style={styles.errText}>{errors.description}</Text>
                  ) : null}
                </View>
              </Card>
            )}

            {/* ============================================================
                STEP 2: QUANTITY, PRICE, SOURCING (§8)
               ============================================================ */}
            {step === 1 && (
              <Card style={styles.card}>
                <Text style={styles.sectionTitle}>2. Quantity, price, sourcing</Text>

                {/* Quantity needed + UOM segmented control */}
                <View style={styles.fieldGroup}>
                  <Input
                    label="Quantity needed *"
                    value={quantity}
                    onChangeText={setQuantity}
                    placeholder="e.g. 500"
                    keyboardType="decimal-pad"
                  />
                  {errors.quantity ? (
                    <Text style={styles.errText}>{errors.quantity}</Text>
                  ) : null}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Unit of measure *</Text>
                  <View style={styles.chipsWrap}>
                    {UOM_OPTIONS.map(opt => {
                      const active = uom === opt.code;
                      return (
                        <TouchableOpacity
                          key={opt.code}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setUom(opt.code)}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              active && styles.choiceChipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Target price per unit (Optional) */}
                <View style={styles.fieldGroup}>
                  <Input
                    label={`Target price per ${uom} (₹) — Optional`}
                    value={expectedPricePerUnit}
                    onChangeText={setExpectedPricePerUnit}
                    placeholder="Optional budget benchmark..."
                    keyboardType="decimal-pad"
                  />
                  <Text style={styles.hintText}>
                    When empty, sellers see "Open price".
                  </Text>
                  {errors.expectedPricePerUnit ? (
                    <Text style={styles.errText}>{errors.expectedPricePerUnit}</Text>
                  ) : null}
                </View>

                {/* Delivery preference */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Delivery preference *</Text>
                  <View style={styles.chipsWrap}>
                    {DELIVERY_OPTIONS.map(opt => {
                      const active = deliveryPref === opt.code;
                      return (
                        <TouchableOpacity
                          key={opt.code}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => setDeliveryPref(opt.code)}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              active && styles.choiceChipTextActive,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                {/* Sourcing States Multi-Select (§8 Step 2) */}
                <View style={styles.fieldGroup}>
                  <Text style={styles.fieldLabel}>Sourcing states *</Text>
                  <View style={styles.chipsWrap}>
                    {operatingStates.map(st => {
                      const active = selectedStateIds.some(id => sameGuid(id, st.id));
                      return (
                        <TouchableOpacity
                          key={st.id}
                          style={[styles.choiceChip, active && styles.choiceChipActive]}
                          onPress={() => toggleState(st.id)}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              active && styles.choiceChipTextActive,
                            ]}
                          >
                            {active ? `✓ ${st.name}` : st.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                  {errors.states ? <Text style={styles.errText}>{errors.states}</Text> : null}
                </View>

                {/* Sourcing Districts Multi-Select (§8 Step 2) */}
                <View style={styles.fieldGroup}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.fieldLabel}>Sourcing districts *</Text>
                    {districtsForChosenStates.length > 1 && (
                      <TouchableOpacity
                        onPress={() => {
                          const allIds = districtsForChosenStates.map(d => d.id);
                          const allSelected = allIds.every(id =>
                            selectedDistrictIds.some(sel => sameGuid(sel, id))
                          );
                          setSelectedDistrictIds(allSelected ? [] : allIds);
                        }}
                      >
                        <Text style={styles.selectAllLink}>
                          {districtsForChosenStates.every(d =>
                            selectedDistrictIds.some(sel => sameGuid(sel, d.id))
                          )
                            ? 'Clear all'
                            : 'Select all'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {selectedStateIds.length === 0 ? (
                    <Text style={styles.hintText}>Select at least one state above.</Text>
                  ) : (
                    <View style={styles.chipsWrap}>
                      {districtsForChosenStates.map(dt => {
                        const active = selectedDistrictIds.some(id => sameGuid(id, dt.id));
                        const showStateSuffix =
                          selectedStateIds.length > 1 && Boolean(dt.stateName);
                        const label = showStateSuffix
                          ? `${dt.name} (${dt.stateName})`
                          : dt.name;
                        return (
                          <TouchableOpacity
                            key={dt.id}
                            style={[styles.choiceChip, active && styles.choiceChipActive]}
                            onPress={() => toggleDistrict(dt.id)}
                          >
                            <Text
                              style={[
                                styles.choiceChipText,
                                active && styles.choiceChipTextActive,
                              ]}
                            >
                              {active ? `✓ ${label}` : label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}
                  <Text style={styles.hintText}>
                    Only {productTypeLabel} sellers who operate in these districts can respond.
                  </Text>
                  {errors.districts ? (
                    <Text style={styles.errText}>{errors.districts}</Text>
                  ) : null}
                </View>
              </Card>
            )}

            {/* ============================================================
                STEP 3: TERMS, PHOTOS, SUBMIT (§8)
               ============================================================ */}
            {step === 2 && (
              <>
                <Card style={styles.card}>
                  <Text style={styles.sectionTitle}>3. Terms, photos, submit</Text>

                  {/* Accept partial fill proposals */}
                  <TouchableOpacity
                    style={styles.toggleCard}
                    activeOpacity={0.85}
                    onPress={() => setAllowPartialFill(prev => !prev)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.toggleTitle}>Accept partial fill proposals</Text>
                      <Text style={styles.toggleDesc}>
                        Permit sellers to propose lower quantities
                      </Text>
                    </View>
                    <View style={[styles.switchPill, allowPartialFill && styles.switchPillOn]}>
                      <Text style={styles.switchPillText}>
                        {allowPartialFill ? 'ON' : 'OFF'}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Minimum proposal quantity when partial fill is ON */}
                  {allowPartialFill && (
                    <View style={styles.fieldGroup}>
                      <Input
                        label={`Minimum proposal quantity (${uom}) *`}
                        value={minProposalQuantity}
                        onChangeText={setMinProposalQuantity}
                        placeholder="20"
                        keyboardType="decimal-pad"
                      />
                      {errors.minProposalQuantity ? (
                        <Text style={styles.errText}>{errors.minProposalQuantity}</Text>
                      ) : null}
                    </View>
                  )}

                  {/* Open to counter offers (§8 Step 3 / Decision Q1) */}
                  <TouchableOpacity
                    style={styles.toggleCard}
                    activeOpacity={0.85}
                    onPress={() => setOpenToCounter(prev => !prev)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.toggleTitle}>Open to counter offers</Text>
                      <Text style={styles.toggleDesc}>
                        {openToCounter
                          ? 'Allow sellers to negotiate target prices'
                          : "Sellers can't send counter offers. You accept or decline their proposals as sent."}
                      </Text>
                    </View>
                    <View style={[styles.switchPill, openToCounter && styles.switchPillOn]}>
                      <Text style={styles.switchPillText}>
                        {openToCounter ? 'ON' : 'OFF'}
                      </Text>
                    </View>
                  </TouchableOpacity>

                  {/* Request validity */}
                  <View style={styles.fieldGroup}>
                    <Text style={styles.fieldLabel}>Request validity *</Text>
                    <View style={styles.chipsWrap}>
                      {VALIDITY_OPTIONS.map(hrs => {
                        const active = validityHours === hrs;
                        return (
                          <TouchableOpacity
                            key={hrs}
                            style={[styles.choiceChip, active && styles.choiceChipActive]}
                            onPress={() => setValidityHours(hrs)}
                          >
                            <Text
                              style={[
                                styles.choiceChipText,
                                active && styles.choiceChipTextActive,
                              ]}
                            >
                              {hrs}h
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <Text style={styles.hintText}>
                      Your request goes live for {validityHours} hours after approval.
                    </Text>
                  </View>
                </Card>

                {/* Photos Card */}
                <Card style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.sectionTitle}>Reference Photos (Optional)</Text>
                    <Text style={styles.hintText}>{photos.length}/5</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={styles.photoBtn}
                      onPress={captureFromCamera}
                      disabled={photos.length >= 5}
                    >
                      <Icon name="camera" size={16} color={T.navy} />
                      <Text style={styles.photoBtnText}>Take photo</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.photoBtn}
                      onPress={pickFromGallery}
                      disabled={photos.length >= 5}
                    >
                      <Icon name="plus" size={16} color={T.navy} />
                      <Text style={styles.photoBtnText}>Choose from gallery</Text>
                    </TouchableOpacity>
                  </View>

                  {photos.length > 0 && (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 10, paddingTop: 6 }}
                    >
                      {photos.map((p, idx) => (
                        <View key={p.id} style={styles.photoTile}>
                          <Image source={{ uri: p.uri }} style={styles.photoImg} />
                          {idx === 0 && (
                            <View style={styles.coverBadge}>
                              <Text style={styles.coverBadgeText}>Cover</Text>
                            </View>
                          )}
                          <TouchableOpacity
                            style={styles.removePhotoBtn}
                            onPress={() => removePhoto(p)}
                          >
                            <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>
                              ✕
                            </Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </ScrollView>
                  )}
                </Card>
              </>
            )}
          </ScrollView>

          {/* Bottom Bar (hidden while typing to maximize form height) */}
          {!keyboardVisible && (
            <View style={styles.bottomBar}>
              {step < 2 ? (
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
                    onPress={handleContinue}
                    style={styles.footerPrimaryWrap}
                    activeOpacity={0.88}
                  >
                    <LinearGradient
                      colors={['#FFA000', '#E58E00']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.footerPrimaryGrad}
                    >
                      <Text style={styles.footerPrimaryText}>Continue →</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  <TouchableOpacity
                    disabled={submitting}
                    onPress={() => confirmAndSave('draft')}
                    style={[styles.footerSecondaryBtn, submitting && { opacity: 0.6 }]}
                    activeOpacity={0.82}
                  >
                    <Text style={styles.footerSecondaryText}>
                      {submitting && submitAction === 'draft' ? 'Saving…' : 'Save Draft'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={submitting}
                    onPress={() => confirmAndSave('submit')}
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
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setShowCatSheet(false)}
          />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select {productTypeLabel} Category</Text>
              <TouchableOpacity onPress={() => setShowCatSheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={categories}
              keyExtractor={c => c.id}
              renderItem={({ item }) => {
                const active = sameGuid(item.id, categoryId);
                return (
                  <TouchableOpacity
                    style={[styles.sheetOption, active && styles.sheetOptionActive]}
                    onPress={() => {
                      setCategoryId(item.id);
                      setShowCatSheet(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.sheetOptionText,
                        active && styles.sheetOptionTextActive,
                      ]}
                    >
                      {item.name}
                    </Text>
                    {active && <Icon name="check" size={16} color={T.navy} />}
                  </TouchableOpacity>
                );
              }}
            />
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
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            onPress={() => setShowSubSheet(false)}
          />
          <View style={styles.sheetBox}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Select Variety (Subcategory)</Text>
              <TouchableOpacity onPress={() => setShowSubSheet(false)}>
                <Icon name="x" size={20} color={T.text2} />
              </TouchableOpacity>
            </View>
            <FlatList
              data={subcategories}
              keyExtractor={s => s.id}
              renderItem={({ item }) => {
                const active = sameGuid(item.id, subcategoryId);
                return (
                  <TouchableOpacity
                    style={[styles.sheetOption, active && styles.sheetOptionActive]}
                    onPress={() => {
                      setSubcategoryId(item.id);
                      setShowSubSheet(false);
                    }}
                  >
                    <Text
                      style={[
                        styles.sheetOptionText,
                        active && styles.sheetOptionTextActive,
                      ]}
                    >
                      {item.name}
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
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  subText: { fontSize: 13, color: T.text3 },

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
  wizardCrestCompact: { paddingBottom: 10, gap: 7 },
  crestTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16 },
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
  stepPill: { backgroundColor: T.amber, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  stepPillText: { fontSize: 11, fontWeight: '900', color: '#FFFFFF' },
  doneKbPill: { backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  doneKbPillText: { fontSize: 11.5, fontWeight: '900', color: T.navy },
  stepBarsRow: { flexDirection: 'row', gap: 6, paddingHorizontal: 16 },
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
  blockingCard: { padding: 24, alignItems: 'center', gap: 12, marginBottom: 0 },
  blockingIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockingTitle: { fontSize: 18, fontWeight: '900', color: T.text1 },
  blockingBody: { fontSize: 14, color: T.text2, textAlign: 'center', lineHeight: 20 },

  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  card: { padding: 16, gap: 14, marginBottom: 0 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: T.text1 },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 12, fontWeight: '800', color: T.text2 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectAllLink: { fontSize: 12, fontWeight: '800', color: T.navy },

  pickerBtn: {
    height: 46,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerBtnText: { fontSize: 14, fontWeight: '700', color: T.text1 },
  inputError: { borderColor: T.danger },
  errText: { fontSize: 11, fontWeight: '700', color: T.danger },
  hintText: { fontSize: 11, color: T.text3, fontWeight: '600' },
  charCount: { fontSize: 11, color: T.text3, textAlign: 'right' },

  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.cardBorder,
    backgroundColor: T.bg,
  },
  choiceChipActive: { backgroundColor: T.navy, borderColor: T.navy },
  choiceChipText: { fontSize: 12, fontWeight: '700', color: T.text2 },
  choiceChipTextActive: { color: '#fff', fontWeight: '800' },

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
  toggleTitle: { fontSize: 14, fontWeight: '800', color: T.text1 },
  toggleDesc: { fontSize: 12, color: T.text2, marginTop: 2, lineHeight: 17 },
  switchPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: T.cardBorder,
  },
  switchPillOn: { backgroundColor: T.green },
  switchPillText: { fontSize: 11, fontWeight: '800', color: '#fff' },

  photoBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: T.navy,
    backgroundColor: `${T.navy}06`,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoBtnText: { fontSize: 12, fontWeight: '800', color: T.navy },
  photoTile: {
    width: 100,
    height: 100,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: T.cardBorder,
  },
  photoImg: { width: '100%', height: '100%' },
  coverBadge: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: T.amber,
  },
  coverBadgeText: { fontSize: 9, fontWeight: '800', color: '#fff' },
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

  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1.5,
    borderColor: '#FECACA',
  },
  errorBannerText: { flex: 1, fontSize: 13, fontWeight: '700', color: T.danger },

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
  footerPrimaryWrap: { flex: 1.5, borderRadius: 14, overflow: 'hidden' },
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
