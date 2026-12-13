const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const VIDEO_PATH_PREFIXES = new Set(['embed', 'v', 'e', 'shorts', 'live', 'vi']);

function asValidVideoId(value: string | null | undefined): string | null {
  if (!value) return null;
  return VIDEO_ID_REGEX.test(value) && value.toLowerCase() !== 'videoseries' ? value : null;
}

function stripOuterWrappers(value: string): string {
  return value.replace(/^[\s"'<(\[]+|[\s"'>)\],.;:!?]+$/g, '');
}

function parseFromUrlCandidate(rawCandidate: string, depth = 0): string | null {
  if (depth > 2 || !rawCandidate) return null;

  const normalized = rawCandidate.trim().replace(/&amp;/g, '&');
  if (!normalized) return null;

  // Handle youtube://VIDEO_ID before URL parsing lowercases the hostname
  const directAppMatch = normalized.match(/^youtube:\/\/([a-zA-Z0-9_-]{11})(?:[/?#]|$)/i);
  const directAppId = asValidVideoId(directAppMatch?.[1]);
  if (directAppId) {
    return directAppId;
  }

  let parsed: URL;
  try {
    const withProtocol = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(normalized)
      ? normalized
      : `https://${normalized}`;
    parsed = new URL(withProtocol);
  } catch {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  const host = parsed.hostname.toLowerCase();

  // Handle youtube://watch?v=VIDEO_ID
  if (protocol === 'youtube:') {
    const vParam = asValidVideoId(parsed.searchParams.get('v'));
    if (vParam) return vParam;
    const segments = parsed.pathname.split('/').filter(Boolean);
    return asValidVideoId(segments[0]);
  }

  // Handle youtu.be short links
  if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
    const vParam = asValidVideoId(parsed.searchParams.get('v'));
    if (vParam) return vParam;

    const segments = parsed.pathname.split('/').filter(Boolean);
    const firstId = asValidVideoId(segments[0]);
    if (firstId) return firstId;

    if (segments.length >= 2 && VIDEO_PATH_PREFIXES.has(segments[0].toLowerCase())) {
      return asValidVideoId(segments[1]);
    }
    return null;
  }

  // Handle youtube.com and youtube-nocookie.com (including www, m, music, gaming subdomains)
  const isYouTubeHost =
    host === 'youtube.com' ||
    host.endsWith('.youtube.com') ||
    host === 'youtube-nocookie.com' ||
    host.endsWith('.youtube-nocookie.com');

  if (isYouTubeHost) {
    const vParam = asValidVideoId(parsed.searchParams.get('v'));
    if (vParam) return vParam;

    const viParam = asValidVideoId(parsed.searchParams.get('vi'));
    if (viParam) return viParam;

    if (parsed.hash) {
      const hashBody = parsed.hash.replace(/^#/, '');
      const hashQuery = hashBody.includes('?') ? hashBody.split('?').slice(1).join('?') : hashBody;
      const hashV = asValidVideoId(new URLSearchParams(hashQuery).get('v'));
      if (hashV) return hashV;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length >= 2 && VIDEO_PATH_PREFIXES.has(segments[0].toLowerCase())) {
      const pathId = asValidVideoId(segments[1]);
      if (pathId) return pathId;
    }

    if (segments[0]?.toLowerCase() === 'attribution_link') {
      const uParam = parsed.searchParams.get('u');
      if (uParam) {
        try {
          const resolved = new URL(uParam, 'https://www.youtube.com').toString();
          return parseFromUrlCandidate(resolved, depth + 1);
        } catch {
          return null;
        }
      }
    }

    if (segments[0]?.toLowerCase() === 'oembed') {
      const targetUrl = parsed.searchParams.get('url');
      if (targetUrl) {
        return parseFromUrlCandidate(targetUrl, depth + 1);
      }
    }

    return null;
  }

  // Handle Google search redirect URLs wrapping a YouTube link
  if ((host === 'google.com' || host.endsWith('.google.com')) && parsed.pathname === '/url') {
    const targetUrl = parsed.searchParams.get('url') || parsed.searchParams.get('q');
    if (targetUrl) {
      return parseFromUrlCandidate(targetUrl, depth + 1);
    }
  }

  // Handle YouTube thumbnail image URLs (i.ytimg.com/vi/<id>/...)
  if (host === 'i.ytimg.com' || host === 'img.youtube.com') {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length >= 2 && (segments[0] === 'vi' || segments[0] === 'vi_webp')) {
      return asValidVideoId(segments[1]);
    }
  }

  return null;
}

/**
 * Extracts an 11-character YouTube Video ID from a raw ID, standard/mobile/music watch URL,
 * youtu.be short link, Shorts, Live, Embed (including youtube-nocookie.com), or pasted share text.
 */
export function extractYouTubeVideoId(input: string): string | null {
  if (!input || typeof input !== 'string') return null;

  const cleaned = input.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) return null;

  const directId = asValidVideoId(cleaned);
  if (directId) {
    return directId;
  }

  const stripped = stripOuterWrappers(cleaned);
  const strippedId = asValidVideoId(stripped);
  if (strippedId) {
    return strippedId;
  }

  const direct = parseFromUrlCandidate(cleaned) ?? parseFromUrlCandidate(stripped);
  if (direct) return direct;

  // Fallback: extract embedded URL tokens from pasted prose, markdown, or iframe snippets
  const urlTokens = cleaned.match(
    /(?:https?:\/\/|youtube:\/\/|(?:[\w-]+\.)?(?:youtube(?:-nocookie)?\.com|youtu\.be|i\.ytimg\.com)\/)[^\s"'<>]+/gi
  );
  if (urlTokens) {
    for (const token of urlTokens) {
      const candidate =
        parseFromUrlCandidate(token) ?? parseFromUrlCandidate(stripOuterWrappers(token));
      if (candidate) return candidate;
    }
  }

  return null;
}
