import React, { useState } from 'react';
import { MediaAttachment } from '@/contexts/PostsContext';
import { FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import MediaLightbox from '@/components/MediaLightbox';

/**
 * Carousel viewer for post media: images/gifs slide horizontally,
 * videos/documents are stacked underneath.
 */
const PostMediaCarousel: React.FC<{ media: MediaAttachment[] }> = ({ media }) => {
  const [index, setIndex] = useState(0);
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const slides = media.filter((m) => m.type === 'image' || m.type === 'gif');
  const others = media.filter((m) => m.type !== 'image' && m.type !== 'gif');

  if (slides.length === 0 && others.length === 0) return null;

  return (
    <div className="space-y-2">
      {slides.length > 0 && (
        <div className="relative rounded-lg overflow-hidden border border-border bg-muted">
          <button
            type="button"
            onClick={() => setOpenIdx(media.indexOf(slides[index]))}
            className="block w-full"
          >
            <img
              src={slides[index].url}
              alt=""
              loading="lazy"
              className="w-full max-h-[28rem] object-contain bg-black/5"
            />
          </button>
          {slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setIndex((i) => (i - 1 + slides.length) % slides.length); }}
                className="absolute left-2 top-1/2 -translate-y-1/2 bg-background/80 hover:bg-background rounded-full p-1.5 shadow"
                aria-label="Anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setIndex((i) => (i + 1) % slides.length); }}
                className="absolute right-2 top-1/2 -translate-y-1/2 bg-background/80 hover:bg-background rounded-full p-1.5 shadow"
                aria-label="Próximo"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
                {slides.map((_, i) => (
                  <span
                    key={i}
                    className={`w-1.5 h-1.5 rounded-full transition-all ${i === index ? 'bg-primary w-3' : 'bg-background/70'}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {others.map((m, i) => (
        <button
          key={i}
          type="button"
          onClick={() => setOpenIdx(media.indexOf(m))}
          className="w-full text-left rounded-lg overflow-hidden border border-border hover:opacity-95"
        >
          {m.type === 'video' ? (
            <div className="relative">
              <video src={m.url} className="w-full max-h-80 pointer-events-none" />
              <div className="absolute inset-0 flex items-center justify-center bg-black/30">
                <div className="w-12 h-12 rounded-full bg-card/90 flex items-center justify-center">
                  <span className="text-foreground text-xl">▶</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 p-3 w-full hover:bg-muted transition-colors">
              <FileText className="w-6 h-6 text-primary shrink-0" />
              <span className="text-sm text-foreground truncate">{m.name || 'Documento'}</span>
            </div>
          )}
        </button>
      ))}

      <MediaLightbox media={media} startIndex={openIdx ?? 0} open={openIdx !== null} onClose={() => setOpenIdx(null)} />
    </div>
  );
};

export default PostMediaCarousel;
