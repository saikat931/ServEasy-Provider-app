import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

export interface ScalePixelUploadResult {
  success: boolean;
  downloadUrl?: string;
  filename?: string;
  savedPercent?: number;
  compressedSizeKb?: number;
  originalSizeKb?: number;
  message?: string;
}

export const SCALEPIXEL_API_URL = 'https://scalepixel.onrender.com/api/v1';
export const SCALEPIXEL_SOURCE_KEY = 'sp_live_pk_scalepixel_starter';
export const SCALEPIXEL_SECRET_KEY = 'sp_live_sk_a92d8f1e4c7b30129481bfe48102a991';

// ServEasy dedicated permanent media storage server (ScalePixel is strictly for compression only)
export const SERVEASY_MEDIA_UPLOAD_URL = 'https://growing-darkgreen-herring-66.hostingersite.com/upload-api.php';

export type ServEasyMediaCategory = 'provider_profile' | 'provider_kyc' | 'provider_shop';

interface CompressOptions {
  mode: 'avatar' | 'document' | 'gallery' | 'balanced';
  format: 'jpeg' | 'webp';
  prefix: string;
  quality: string;
  width: string;
  height: string;
  fit: 'cover' | 'inside';
  mediaCategory: ServEasyMediaCategory;
  defaultFileName: string;
  successMessage: string;
}

interface ScalePixelCompressedMeta {
  downloadUrl: string;
  filename: string;
  savedPercent?: number;
  compressedSizeKb?: number;
  originalSizeKb?: number;
}

function inferMimeType(imageUri: string, defaultFileName: string): { mimeType: string; ext: string } {
  const uriParts = imageUri.split('/');
  const originalFileName = uriParts[uriParts.length - 1] || defaultFileName;
  const rawExt = originalFileName.split('.').pop()?.toLowerCase() || 'jpg';
  if (rawExt === 'png') return { mimeType: 'image/png', ext: 'png' };
  if (rawExt === 'webp') return { mimeType: 'image/webp', ext: 'webp' };
  return { mimeType: 'image/jpeg', ext: 'jpg' };
}

function safeJsonParse(raw: string): any {
  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  return JSON.parse(cleaned);
}

function normalizeScalePixelUrl(url: string): string {
  if (url.startsWith('http://scalepixel.onrender.com')) {
    return url.replace('http://', 'https://');
  }
  return url;
}

/**
 * Step 1: Compress and crop/resize the image using ScalePixel (ephemeral compression engine only).
 */
async function compressWithScalePixel(
  imageUri: string,
  mimeType: string,
  opts: CompressOptions
): Promise<ScalePixelCompressedMeta | null> {
  // 1A. Try native FileSystem.uploadAsync
  try {
    if (FileSystem.uploadAsync) {
      const uploadResponse = await FileSystem.uploadAsync(
        `${SCALEPIXEL_API_URL}/compress.php`,
        imageUri,
        {
          httpMethod: 'POST',
          uploadType: FileSystem.FileSystemUploadType.MULTIPART,
          fieldName: 'file',
          mimeType,
          headers: {
            Accept: 'application/json',
            'X-ScalePixel-Key': SCALEPIXEL_SOURCE_KEY,
            'X-ScalePixel-Secret': SCALEPIXEL_SECRET_KEY,
          },
          parameters: {
            mode: opts.mode,
            prefix: opts.prefix,
            include_seconds: '1',
            format: opts.format,
            quality: opts.quality,
            width: opts.width,
            height: opts.height,
            fit: opts.fit,
          },
        }
      );

      if (uploadResponse?.body) {
        const json = safeJsonParse(uploadResponse.body);
        if (json.status === 'success' && json.data?.download_url) {
          return {
            downloadUrl: normalizeScalePixelUrl(json.data.download_url),
            filename: json.data.filename || `${opts.prefix}.jpg`,
            savedPercent: json.data.saved_percent,
            compressedSizeKb: json.data.compressed_size_kb,
            originalSizeKb: json.data.original_size_kb,
          };
        }
        if (json.message) {
          console.warn('[ScalePixel] uploadAsync compression error:', json.message);
        }
      }
    }
  } catch (fsErr: any) {
    console.warn('[ScalePixel] FileSystem.uploadAsync error, trying base64 fallback:', fsErr?.message || fsErr);
  }

  // 1B. Base64 fallback for React Native / Hermes compatibility
  try {
    if (FileSystem.readAsStringAsync) {
      const base64Data = await FileSystem.readAsStringAsync(imageUri, {
        encoding: FileSystem.EncodingType.Base64,
      });
      if (base64Data) {
        const dataUri = `data:${mimeType};base64,${base64Data}`;
        const bodyParams = new URLSearchParams();
        bodyParams.append('image_base64', dataUri);
        bodyParams.append('mode', opts.mode);
        bodyParams.append('prefix', opts.prefix);
        bodyParams.append('include_seconds', '1');
        bodyParams.append('format', opts.format);
        bodyParams.append('quality', opts.quality);
        bodyParams.append('width', opts.width);
        bodyParams.append('height', opts.height);
        bodyParams.append('fit', opts.fit);

        const res = await fetch(`${SCALEPIXEL_API_URL}/compress.php`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'X-ScalePixel-Key': SCALEPIXEL_SOURCE_KEY,
            'X-ScalePixel-Secret': SCALEPIXEL_SECRET_KEY,
          },
          body: bodyParams.toString(),
        });

        const json = safeJsonParse(await res.text());
        if (json.status === 'success' && json.data?.download_url) {
          return {
            downloadUrl: normalizeScalePixelUrl(json.data.download_url),
            filename: json.data.filename || `${opts.prefix}.jpg`,
            savedPercent: json.data.saved_percent,
            compressedSizeKb: json.data.compressed_size_kb,
            originalSizeKb: json.data.original_size_kb,
          };
        }
      }
    }
  } catch (b64Err: any) {
    console.warn('[ScalePixel] Base64 compression fallback failed:', b64Err?.message || b64Err);
  }

  return null;
}

/**
 * Step 2: Upload final image file directly to ServEasy Media Server
 * (growing-darkgreen-herring-66.hostingersite.com/public_html/uploads/providers/...).
 */
async function uploadToServEasyMediaServer(
  localUri: string,
  mimeType: string,
  category: ServEasyMediaCategory,
  prefix: string,
  filenameHint: string
): Promise<{ success: boolean; fullUrl?: string; filename?: string; message?: string }> {
  // Native multipart upload via FileSystem.uploadAsync
  try {
    if (Platform.OS !== 'web' && FileSystem.uploadAsync) {
      const uploadResponse = await FileSystem.uploadAsync(
        SERVEASY_MEDIA_UPLOAD_URL,
        localUri,
        {
          httpMethod: 'POST',
          uploadType: FileSystem.FileSystemUploadType.MULTIPART,
          fieldName: 'file',
          mimeType,
          headers: {
            Accept: 'application/json',
          },
          parameters: {
            category,
            prefix,
          },
        }
      );

      if (uploadResponse?.body) {
        const json = safeJsonParse(uploadResponse.body);
        if (json.status === 'success' && json.full_url) {
          let fullUrl = String(json.full_url);
          if (fullUrl.startsWith('http://growing-darkgreen-herring-66.hostingersite.com')) {
            fullUrl = fullUrl.replace('http://', 'https://');
          }
          return {
            success: true,
            fullUrl,
            filename: json.filename || filenameHint,
            message: json.message,
          };
        }
        return {
          success: false,
          message: json.message || 'ServEasy Media Server rejected file upload',
        };
      }
    }
  } catch (fsErr: any) {
    console.warn('[ServEasy Media] FileSystem.uploadAsync error, trying fetch FormData:', fsErr?.message || fsErr);
  }

  // Fallback FormData upload (for Web or if FileSystem.uploadAsync is unavailable)
  const formData = new FormData();
  formData.append('category', category);
  formData.append('prefix', prefix);
  if (Platform.OS === 'web') {
    const fileRes = await fetch(localUri);
    const blob = await fileRes.blob();
    (formData as any).append('file', blob, filenameHint);
  } else {
    formData.append('file', {
      uri: localUri,
      name: filenameHint,
      type: mimeType,
    } as any);
  }

  const res = await fetch(SERVEASY_MEDIA_UPLOAD_URL, {
    method: 'POST',
    headers: { Accept: 'application/json' },
    body: formData,
  });
  const json = safeJsonParse(await res.text());
  if (json.status === 'success' && json.full_url) {
    let fullUrl = String(json.full_url);
    if (fullUrl.startsWith('http://growing-darkgreen-herring-66.hostingersite.com')) {
      fullUrl = fullUrl.replace('http://', 'https://');
    }
    return {
      success: true,
      fullUrl,
      filename: json.filename || filenameHint,
      message: json.message,
    };
  }

  return {
    success: false,
    message: json.message || 'Failed to save image on ServEasy Media Server',
  };
}

/**
 * Shared pipeline:
 * 1. Compress image via ScalePixel (compression only, never permanent storage)
 * 2. Download compressed file locally & purge ScalePixel temp file
 * 3. Upload permanently to ServEasy Media Server (growing-darkgreen-herring-66.hostingersite.com)
 */
async function compressAndStoreImage(
  imageUri: string,
  opts: CompressOptions
): Promise<ScalePixelUploadResult> {
  let tempDownloadedUri: string | null = null;
  try {
    const { mimeType } = inferMimeType(imageUri, opts.defaultFileName);

    // Step 1: Compress via ScalePixel
    const compressed = await compressWithScalePixel(imageUri, mimeType, opts);

    let fileToStoreUri = imageUri;
    let uploadMimeType = mimeType;
    let filenameHint = opts.defaultFileName;

    // Step 2: Pull compressed binary into local temp cache before saving to ServEasy Media Server
    if (compressed?.downloadUrl && FileSystem.cacheDirectory && FileSystem.downloadAsync) {
      try {
        const cleanName = (compressed.filename || opts.defaultFileName).replace(/[^a-zA-Z0-9_.-]/g, '_');
        const targetLocalUri = `${FileSystem.cacheDirectory}sp_compressed_${Date.now()}_${cleanName}`;
        const dlRes = await FileSystem.downloadAsync(compressed.downloadUrl, targetLocalUri);
        if (dlRes && dlRes.status === 200 && dlRes.uri) {
          tempDownloadedUri = dlRes.uri;
          fileToStoreUri = dlRes.uri;
          uploadMimeType = opts.format === 'webp' ? 'image/webp' : 'image/jpeg';
          filenameHint = cleanName;
        }
      } catch (dlErr: any) {
        console.warn('[ScalePixel] Failed to download compressed file, using local image:', dlErr?.message || dlErr);
      }

      // Fire-and-forget immediate cleanup on ScalePixel temp storage
      if (compressed.filename) {
        fetch(`${SCALEPIXEL_API_URL}/purge.php?file=${encodeURIComponent(compressed.filename)}`).catch(() => {});
      }
    }

    // Step 3: Store permanently on ServEasy Media Server
    const stored = await uploadToServEasyMediaServer(
      fileToStoreUri,
      uploadMimeType,
      opts.mediaCategory,
      opts.prefix,
      filenameHint
    );

    if (!stored.success || !stored.fullUrl) {
      return {
        success: false,
        message: stored.message || 'Could not upload image to ServEasy storage',
      };
    }

    return {
      success: true,
      downloadUrl: stored.fullUrl,
      filename: stored.filename,
      savedPercent: compressed?.savedPercent,
      compressedSizeKb: compressed?.compressedSizeKb,
      originalSizeKb: compressed?.originalSizeKb,
      message: opts.successMessage,
    };
  } catch (error: any) {
    console.error('[ImagePipeline] Error processing/storing image:', error);
    return {
      success: false,
      message: error?.message || 'Network error while uploading image',
    };
  } finally {
    if (tempDownloadedUri && FileSystem.deleteAsync) {
      FileSystem.deleteAsync(tempDownloadedUri, { idempotent: true }).catch(() => {});
    }
  }
}

/**
 * Compresses a provider profile photo via ScalePixel (600x600 WebP @ 80%)
 * and stores it permanently on ServEasy Media Server under uploads/providers/profiles/.
 */
export async function uploadProviderAvatarToScalePixel(
  imageUri: string,
  providerId: number | string
): Promise<ScalePixelUploadResult> {
  return compressAndStoreImage(imageUri, {
    mode: 'balanced',
    format: 'webp',
    prefix: `provider_${providerId}`,
    quality: '80',
    width: '600',
    height: '600',
    fit: 'cover',
    mediaCategory: 'provider_profile',
    defaultFileName: `provider_${providerId}.webp`,
    successMessage: 'Profile photo compressed to WebP and saved successfully',
  });
}

/**
 * Compresses a provider KYC document or Live Verification Selfie via ScalePixel
 * and stores it permanently on ServEasy Media Server:
 * - selfie -> WebP in uploads/providers/profiles/ (also used as provider_profiles.profile_photo)
 * - front/back ID -> JPEG in uploads/providers/kyc/
 */
export async function uploadProviderDocToScalePixel(
  imageUri: string,
  providerId: number | string,
  docType: 'front' | 'back' | 'selfie'
): Promise<ScalePixelUploadResult> {
  const isSelfie = docType === 'selfie';
  return compressAndStoreImage(imageUri, {
    mode: isSelfie ? 'balanced' : 'document',
    format: isSelfie ? 'webp' : 'jpeg',
    prefix: `provider_${providerId}_${docType}`,
    quality: '85',
    width: isSelfie ? '800' : '2400',
    height: isSelfie ? '800' : '2400',
    fit: isSelfie ? 'cover' : 'inside',
    mediaCategory: isSelfie ? 'provider_profile' : 'provider_kyc',
    defaultFileName: `provider_${providerId}_${docType}.${isSelfie ? 'webp' : 'jpg'}`,
    successMessage: 'Document photo compressed and saved successfully',
  });
}

/**
 * Compresses a provider showcase / portfolio gallery photo via ScalePixel
 * and stores it permanently on ServEasy Media Server under uploads/providers/shops/.
 */
export async function uploadProviderGalleryPhotoToScalePixel(
  imageUri: string,
  providerId: number | string
): Promise<ScalePixelUploadResult> {
  return compressAndStoreImage(imageUri, {
    mode: 'gallery',
    format: 'jpeg',
    prefix: `provider_${providerId}_gallery`,
    quality: '85',
    width: '2400',
    height: '2400',
    fit: 'inside',
    mediaCategory: 'provider_shop',
    defaultFileName: `provider_${providerId}_gallery.jpg`,
    successMessage: 'Gallery photo compressed and saved successfully',
  });
}
