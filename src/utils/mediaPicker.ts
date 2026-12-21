import { PermissionsAndroid, Platform } from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
  Asset,
} from 'react-native-image-picker';

export interface PickedMediaAsset {
  uri: string;
  fileName: string;
  mimeType: string;
  base64?: string;
}

async function ensureCameraPermission(): Promise<boolean> {
  if (Platform.OS !== 'android') return true;
  try {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.CAMERA,
      {
        title: 'Camera Permission',
        message: 'SarwaMart needs camera access to capture product and receipt photos.',
        buttonPositive: 'Allow',
        buttonNegative: 'Cancel',
      }
    );
    return granted === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
}

function normalizeAssets(assets?: Asset[]): PickedMediaAsset[] {
  if (!assets || assets.length === 0) return [];
  return assets
    .filter(a => Boolean(a.uri))
    .map((a, idx) => ({
      uri: a.uri!,
      fileName: a.fileName || `photo_${Date.now()}_${idx}.jpg`,
      mimeType: a.type || 'image/jpeg',
      base64: a.base64 || undefined,
    }));
}

export async function pickImagesFromGallery(options?: {
  selectionLimit?: number;
  includeBase64?: boolean;
  quality?: number;
}): Promise<{ canceled: boolean; assets: PickedMediaAsset[] }> {
  const res = await launchImageLibrary({
    mediaType: 'photo',
    selectionLimit: options?.selectionLimit ?? 1,
    includeBase64: options?.includeBase64 ?? true,
    maxWidth: 1280,
    maxHeight: 1280,
    quality: (options?.quality ?? 0.75) as any,
  });

  if (res.didCancel || !res.assets?.length) {
    return { canceled: true, assets: [] };
  }
  return { canceled: false, assets: normalizeAssets(res.assets) };
}

export async function captureImageFromCamera(options?: {
  includeBase64?: boolean;
  quality?: number;
}): Promise<{ canceled: boolean; permissionDenied?: boolean; assets: PickedMediaAsset[] }> {
  const ok = await ensureCameraPermission();
  if (!ok) {
    return { canceled: true, permissionDenied: true, assets: [] };
  }

  const res = await launchCamera({
    mediaType: 'photo',
    includeBase64: options?.includeBase64 ?? true,
    maxWidth: 1280,
    maxHeight: 1280,
    quality: (options?.quality ?? 0.75) as any,
    saveToPhotos: false,
  });

  if (res.didCancel || !res.assets?.length) {
    return { canceled: true, assets: [] };
  }
  return { canceled: false, assets: normalizeAssets(res.assets) };
}
