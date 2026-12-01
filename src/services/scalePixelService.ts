import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { API_BASE_URL } from './api';

export interface ScalePixelUploadResult {
  success: boolean;
  downloadUrl?: string;
  filename?: string;
  savedPercent?: number;
  compressedSizeKb?: number;
  originalSizeKb?: number;
  alreadySavedInDb?: boolean;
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
 * Step 1: Compress and crop/resize the image using ScalePixel (with strict 8s timeout so uploads never hang).
 */
async function compressWithScalePixel(
  imageUri: string,
  mimeType: string,
  opts: CompressOptions
): Promise<ScalePixelCompressedMeta | null> {
  // 1A. Try native FileSystem.uploadAsync with 8s cap
  try {
    if (FileSystem.uploadAsync) {
      const uploadPromise = FileSystem.uploadAsync(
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

      const uploadResponse = await Promise.race([
        uploadPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8000)),
      ]);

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
      } else {
        // Timed out waiting on Render cold start — skip slow base64 retry and upload directly
        return null;
      }
    }
  } catch (fsErr: any) {
    console.warn('[ScalePixel] FileSystem.uploadAsync error, skipping to fast direct fallback:', fsErr?.message || fsErr);
    if (Platform.OS !== 'web') {
      return null;
    }
  }

  // 1B. Web-only Base64 fallback with 8s AbortController
  try {
    if (Platform.OS === 'web' && FileSystem.readAsStringAsync) {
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

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const res = await fetch(`${SCALEPIXEL_API_URL}/compress.php`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'X-ScalePixel-Key': SCALEPIXEL_SOURCE_KEY,
            'X-ScalePixel-Secret': SCALEPIXEL_SECRET_KEY,
          },
          body: bodyParams.toString(),
          signal: controller.signal,
        });
        clearTimeout(timer);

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
 * Single-hop backend upload for profile photos & live selfies:
 * Phone -> dealer-auth-api.php (select old photo -> compress to WebP -> delete old + store new on ServEasy Media Server -> save DB).
 */
async function uploadSingleHopToBackend(
  action: 'update_avatar' | 'submit_live_selfie' | 'upload_service_image',
  fieldName: 'avatar' | 'selfie' | 'image',
  imageUri: string,
  providerId: number | string,
  defaultFileName: string,
  extraParams?: Record<string, string>
): Promise<ScalePixelUploadResult> {
  try {
    const { mimeType } = inferMimeType(imageUri, defaultFileName);
    const endpoint = `${API_BASE_URL}/dealer-auth-api.php?action=${action}&provider_id=${providerId}`;
    const cleanParams: Record<string, string> = {
      action,
      provider_id: String(providerId),
      ...(extraParams || {}),
    };

    let rawBody = '';
    if (Platform.OS !== 'web' && FileSystem.uploadAsync) {
      const uploadResponse = await FileSystem.uploadAsync(endpoint, imageUri, {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName,
        mimeType,
        headers: {
          Accept: 'application/json',
          'X-Provider-Id': String(providerId),
        },
        parameters: cleanParams,
      });
      rawBody = uploadResponse?.body || '';
    } else {
      const fd = new FormData();
      Object.entries(cleanParams).forEach(([k, v]) => fd.append(k, v));
      if (Platform.OS === 'web') {
        const fileRes = await fetch(imageUri);
        const blob = await fileRes.blob();
        (fd as any).append(fieldName, blob, defaultFileName);
      } else {
        fd.append(fieldName, { uri: imageUri, name: defaultFileName, type: mimeType } as any);
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { Accept: 'application/json', 'X-Provider-Id': String(providerId) },
        body: fd,
      });
      rawBody = await res.text();
    }

    if (rawBody) {
      const json = safeJsonParse(rawBody);
      const savedUrl = json.avatar_url || json.selfie_url || json.image_url;
      if (json.status === 'success' && savedUrl) {
        return {
          success: true,
          downloadUrl: savedUrl,
          alreadySavedInDb: true,
          message: json.message || 'Photo updated successfully',
        };
      }
      return {
        success: false,
        message: json.message || 'Server could not process the photo',
      };
    }

    return { success: false, message: 'Empty response from upload server' };
  } catch (err: any) {
    console.error(`[SingleHopUpload:${action}] Error:`, err);
    return {
      success: false,
      message: err?.message || 'Network error while uploading photo',
    };
  }
}

/**
 * Single-hop Service Photo upload:
 * Backend compresses to WebP -> deletes previous image (if replaceUrl provided) -> stores in uploads/services/ on ServEasy Media Server.
 */
export async function uploadProviderServiceImageToMediaServer(
  imageUri: string,
  providerId: number | string,
  replaceUrl?: string
): Promise<ScalePixelUploadResult> {
  return uploadSingleHopToBackend(
    'upload_service_image',
    'image',
    imageUri,
    providerId,
    `service_${providerId}.jpg`,
    replaceUrl ? { replace_url: replaceUrl } : undefined
  );
}

/**
 * Single-hop Profile Photo upload:
 * Backend selects current photo -> compresses to 600x600 WebP -> deletes old photo -> stores new WebP on ServEasy Media Server.
 */
export async function uploadProviderAvatarToScalePixel(
  imageUri: string,
  providerId: number | string
): Promise<ScalePixelUploadResult> {
  return uploadSingleHopToBackend('update_avatar', 'avatar', imageUri, providerId, `provider_${providerId}.jpg`);
}

/**
 * Uploads a provider KYC document or Live Verification Selfie:
 * - selfie -> Single-hop WebP stored in uploads/providers/profiles/
 * - front/back ID -> Compressed via ScalePixel (8s cap) & stored in uploads/providers/kyc/
 */
export async function uploadProviderDocToScalePixel(
  imageUri: string,
  providerId: number | string,
  docType: 'front' | 'back' | 'selfie'
): Promise<ScalePixelUploadResult> {
  if (docType === 'selfie') {
    return uploadSingleHopToBackend('submit_live_selfie', 'selfie', imageUri, providerId, `provider_${providerId}_selfie.jpg`);
  }
  return compressAndStoreImage(imageUri, {
    mode: 'document',
    format: 'jpeg',
    prefix: `provider_${providerId}_${docType}`,
    quality: '85',
    width: '2400',
    height: '2400',
    fit: 'inside',
    mediaCategory: 'provider_kyc',
    defaultFileName: `provider_${providerId}_${docType}.jpg`,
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
