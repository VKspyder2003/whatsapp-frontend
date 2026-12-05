import {
    getAuthorizationHeaders,
    handleUnauthorized,
    isAuthEndpoint,
    performSingleFlightRefresh
} from '../service/auth-session';
import { getDeletedMessageLabel } from './message-deletion';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const SUPPORTED_FILE_ACCEPT = '.pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg';

const ALLOWED_MIME_TYPES = new Set([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/jpg'
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg']);

const MIME_TO_EXTENSION = {
    'application/pdf': '.pdf',
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg'
};

export const formatDate = (date) => {
    const hours = new Date(date).getHours();
    const minutes = new Date(date).getMinutes();
    return `${hours < 10 ? '0' + hours : hours}:${minutes < 10 ? '0' + minutes : minutes}`;
};

export const formatJoinedDate = (date) => {
    const value = new Date(date);

    if (Number.isNaN(value.getTime())) return '';

    return value.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric'
    });
};

export const getProfilePictureUrl = (user, fallback) => {
    const picture = [
        user?.picture,
        user?.profilePicture,
        user?.avatar,
        user?.photo,
        user?.imageUrl
    ].find((value) => typeof value === 'string' && value.trim());

    return picture || fallback;
};

export const setFallbackImage = (event, fallback) => {
    const image = event.currentTarget;

    if (image.src !== fallback) {
        image.src = fallback;
    }
};

export const formatFileSize = (bytes) => {
    if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) {
        return '';
    }
    if (bytes < 1024) {
        return `${bytes} B`;
    }
    if (bytes < 1024 * 1024) {
        return `${Math.round(bytes / 1024)} KB`;
    }
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const validateLocalAttachment = (file) => {
    if (!file) {
        return { valid: false, message: 'No file selected.' };
    }

    const name = typeof file.name === 'string' ? file.name : '';
    const dotIndex = name.lastIndexOf('.');
    const ext = dotIndex !== -1 ? name.slice(dotIndex).toLowerCase() : '';
    const mime = typeof file.type === 'string' ? file.type.toLowerCase() : '';

    const mimeAllowed = mime ? ALLOWED_MIME_TYPES.has(mime) : false;
    const extAllowed = ext ? ALLOWED_EXTENSIONS.has(ext) : false;

    if (!mimeAllowed && !(mime === '' && extAllowed)) {
        return {
            valid: false,
            message: 'Only PDF, JPG, JPEG, and PNG files are supported.'
        };
    }

    if (ext && !extAllowed) {
        return {
            valid: false,
            message: 'Only PDF, JPG, JPEG, and PNG files are supported.'
        };
    }

    if (typeof file.size === 'number' && file.size === 0) {
        return {
            valid: false,
            message: 'The selected file is empty.'
        };
    }

    if (typeof file.size === 'number' && file.size > MAX_FILE_SIZE_BYTES) {
        return {
            valid: false,
            message: 'File size exceeds the 10 MB limit.'
        };
    }

    return { valid: true };
};

export const extractLegacyFilenameFromUrl = (rawUrl) => {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
        return '';
    }

    try {
        const cleanUrl = rawUrl.split('?')[0].split('#')[0];
        const rawSegment = cleanUrl.split('/').pop() || '';
        const decoded = decodeURIComponent(rawSegment).replace(/^\d+-blog-/, '');

        // Do not surface bare 24-char GridFS ObjectIds as user-facing filenames.
        if (/^[a-f0-9]{24}$/i.test(decoded)) {
            return '';
        }

        return decoded;
    } catch (error) {
        return '';
    }
};

export const getMessageAttachmentInfo = (message) => {
    const attachment = message?.attachment || null;
    const rawText = typeof message?.text === 'string' ? message.text : '';
    const legacyUrl = !attachment?.url && /^https?:\/\//i.test(rawText) ? rawText : '';
    const url = attachment?.url || legacyUrl;
    const mimeType = (attachment?.mimeType || '').toLowerCase();
    const filename =
        attachment?.filename ||
        extractLegacyFilenameFromUrl(url) ||
        'Attachment';

    const isPdf = mimeType === 'application/pdf' || /\.pdf$/i.test(filename);
    const isImage = !isPdf && (mimeType.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(filename));

    const trimmedText = rawText.trim();
    const caption =
        attachment?.url &&
        trimmedText &&
        trimmedText !== attachment.url &&
        trimmedText !== attachment.filename
            ? rawText
            : '';

    return {
        fileId: attachment?.fileId || '',
        url,
        filename,
        mimeType,
        size: attachment?.size,
        isPdf,
        isImage,
        caption
    };
};

export const formatConversationPreview = (message, currentUserSub) => {
    if (!message) {
        return '';
    }

    const deletedLabel = getDeletedMessageLabel(message, currentUserSub);
    if (deletedLabel) {
        return deletedLabel;
    }

    const isFileMessage =
        message.type === 'file' ||
        Boolean(message.attachment?.url || message.attachment?.filename);

    if (isFileMessage) {
        const { filename, isImage, mimeType } = getMessageAttachmentInfo(message);
        if (isImage) {
            return '📷 Photo';
        }
        const safeName = filename && filename !== 'Attachment'
            ? filename
            : mimeType === 'application/pdf'
                ? 'Document.pdf'
                : 'Document';
        return `📎 ${safeName}`;
    }

    return typeof message.text === 'string' ? message.text : '';
};

export const parseContentDispositionFilename = (headerValue) => {
    if (typeof headerValue !== 'string' || !headerValue) {
        return '';
    }

    const utf8Match = headerValue.match(/filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/i);
    if (utf8Match?.[1]) {
        try {
            return decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, ''));
        } catch (error) {
            // Fall back to quoted filename parameter below
        }
    }

    const basicMatch = headerValue.match(/filename\s*=\s*"([^"]+)"/i) ||
        headerValue.match(/filename\s*=\s*([^;\s]+)/i);
    return basicMatch?.[1]?.trim() || '';
};

const ensureFilenameExtension = (filename, mimeType) => {
    const cleanName = typeof filename === 'string' ? filename.trim() : '';
    const canonicalMime = typeof mimeType === 'string' ? mimeType.split(';')[0].trim().toLowerCase() : '';
    const expectedExt = MIME_TO_EXTENSION[canonicalMime] || '';

    if (!cleanName) {
        return expectedExt ? `attachment${expectedExt}` : 'attachment';
    }

    if (/\.[a-z0-9]{1,10}$/i.test(cleanName)) {
        return cleanName;
    }

    return expectedExt ? `${cleanName}${expectedExt}` : cleanName;
};

export const fetchAuthenticatedMediaResponse = async (
    fileUrl,
    { signal, errorMessage = 'Unable to load attachment.' } = {}
) => {
    if (!fileUrl) {
        throw new Error('Attachment URL is unavailable.');
    }

    const executeFetch = () => {
        const authHeaders = isAuthEndpoint(fileUrl) ? {} : getAuthorizationHeaders();
        const fetchOptions = {};

        if (signal) {
            fetchOptions.signal = signal;
        }
        if (Object.keys(authHeaders).length > 0) {
            fetchOptions.headers = authHeaders;
        }

        return Object.keys(fetchOptions).length > 0
            ? fetch(fileUrl, fetchOptions)
            : fetch(fileUrl);
    };

    let response = await executeFetch();

    if (response.status === 401 && !isAuthEndpoint(fileUrl)) {
        const refreshed = await performSingleFlightRefresh();
        if (refreshed?.token) {
            response = await executeFetch();
        }
    }

    if (response.status === 401 && !isAuthEndpoint(fileUrl)) {
        handleUnauthorized();
        throw new Error('Authentication session expired. Please sign in again.');
    }

    if (!response.ok) {
        throw new Error(errorMessage);
    }

    return response;
};

export const fetchAuthenticatedMediaBlob = async (fileUrl, { signal } = {}) => {
    const response = await fetchAuthenticatedMediaResponse(fileUrl, {
        signal,
        errorMessage: 'Unable to load attachment.'
    });
    const blob = await response.blob();
    const mimeType =
        response.headers?.get?.('content-type') ||
        blob.type ||
        '';

    return { blob, mimeType };
};

export const downloadMedia = async (e, target) => {
    if (e?.preventDefault) {
        e.preventDefault();
    }

    const fileUrl = typeof target === 'string' ? target : target?.url;
    const response = await fetchAuthenticatedMediaResponse(fileUrl, {
        errorMessage: 'Unable to download attachment.'
    });

    const blob = await response.blob();
    const headerFilename = parseContentDispositionFilename(
        response.headers?.get?.('content-disposition')
    );
    const metadataFilename = typeof target === 'object' ? target?.filename : '';
    const fallbackUrlFilename = extractLegacyFilenameFromUrl(fileUrl);
    const resolvedMime =
        response.headers?.get?.('content-type') ||
        (typeof target === 'object' ? target?.mimeType : '') ||
        blob.type ||
        '';

    const downloadFilename = ensureFilenameExtension(
        headerFilename || metadataFilename || fallbackUrlFilename,
        resolvedMime
    );

    const objectUrl = window.URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.style.display = 'none';
    anchor.href = objectUrl;
    anchor.download = downloadFilename;

    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.URL.revokeObjectURL(objectUrl);
};
