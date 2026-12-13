import { NextResponse } from 'next/server';
import { YoutubeTranscript } from 'youtube-transcript';
import { extractYouTubeVideoId } from '@/lib/youtube';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const url = body?.url;
    const lang = body?.lang;

    if (typeof url !== 'string' || !url.trim()) {
      return NextResponse.json({ error: 'Please enter a valid YouTube URL' }, { status: 400 });
    }

    const videoId = extractYouTubeVideoId(url);
    if (!videoId) {
      return NextResponse.json(
        { error: 'Could not extract Video ID. Please check the YouTube link format.' },
        { status: 400 }
      );
    }

    // 1. Fetch metadata via oEmbed (official, reliable, free)
    let title = 'YouTube Video';
    let author = 'YouTube Creator';
    let thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

    try {
      const oembedRes = await fetch(
        `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`
      );
      if (oembedRes.ok) {
        const oembedData = await oembedRes.json();
        title = oembedData.title || title;
        author = oembedData.author_name || author;
        thumbnail = oembedData.thumbnail_url || thumbnail;
      }
    } catch (e) {
      console.warn('oEmbed fetch error:', e);
    }

    // 2. Fetch transcript via YoutubeTranscript
    let transcriptItems: Array<{ text: string; duration: number; offset: number }> = [];
    try {
      transcriptItems = await YoutubeTranscript.fetchTranscript(videoId, {
        lang: lang || 'en',
      });
    } catch {
      // If language-specific failed, fallback to any default track
      try {
        transcriptItems = await YoutubeTranscript.fetchTranscript(videoId);
      } catch (err2: unknown) {
        console.error('Transcript error:', err2);
        return NextResponse.json(
          {
            error:
              'No public transcript or captions available for this video. The creator might have disabled closed captions.',
            videoId,
            title,
            author,
            thumbnail,
            hasTranscript: false,
          },
          { status: 404 }
        );
      }
    }

    if (!transcriptItems || transcriptItems.length === 0) {
      return NextResponse.json(
        {
          error: 'Transcript is empty for this video.',
          videoId,
          title,
          author,
          thumbnail,
          hasTranscript: false,
        },
        { status: 404 }
      );
    }

    // 3. Format timestamped segments and clean text
    const formattedTranscript = transcriptItems.map((item) => {
      const totalSec = Math.floor(item.offset / 1000);
      const mins = Math.floor(totalSec / 60);
      const secs = totalSec % 60;
      const timestamp = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      const cleanText = item.text
        .replace(/&amp;/g, '&')
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/\n/g, ' ')
        .trim();

      return {
        timestamp,
        seconds: totalSec,
        text: cleanText,
      };
    });

    const fullText = formattedTranscript
      .map((t) => t.text)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    const timestampedText = formattedTranscript
      .map((t) => `[${t.timestamp}] ${t.text}`)
      .join('\n');

    return NextResponse.json({
      success: true,
      videoId,
      title,
      author,
      thumbnail,
      transcript: formattedTranscript,
      fullText,
      timestampedText,
      wordCount: fullText.split(/\s+/).length,
      durationMinutes: Math.round(
        (transcriptItems[transcriptItems.length - 1].offset +
          transcriptItems[transcriptItems.length - 1].duration) /
          60000
      ),
    });
  } catch (error: unknown) {
    console.error('YouTube transcript route error:', error);
    const message = error instanceof Error ? error.message : 'Unexpected server error while fetching transcript';
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
