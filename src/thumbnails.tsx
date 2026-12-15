import { useEffect, useRef } from 'react';
import { render, type PortraitAssets } from './render/canvas.ts';
import { photoFilters, type PhotoFilter, type Design } from './render/document.ts';
import { templates } from './templates.ts';
import { Icon } from './icons.tsx';

export function Thumbnail({ design, assets }: { design: Design; assets: PortraitAssets }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      render(design, assets, 112, canvas);
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [design, assets]);
  return <canvas ref={ref} aria-hidden="true" />;
}

export function QuickStyles({ assets, selected, apply, showAll }: {
  assets: PortraitAssets; selected: string; apply: (design: Design) => void; showAll: () => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  function scroll(direction: number) {
    const container = strip.current!;
    container.scrollBy({ left: direction * container.clientWidth * .8 });
  }
  return <section className="quick-styles" aria-label="Quick styles">
    <div className="strip-heading">
      <h2>Quick styles</h2>
      <button className="plain" onClick={showAll}>All templates<Icon name="right" size={14} /></button>
    </div>
    <div className="carousel">
      <button className="icon" aria-label="Previous styles" onClick={() => scroll(-1)}><Icon name="left" /></button>
      <div className="strip" ref={strip}>
        {templates.map(preset => <button key={preset.name} aria-pressed={selected === preset.name}
          aria-label={'Apply ' + preset.name} onClick={() => apply(preset)}>
          <Thumbnail design={preset} assets={assets} />{preset.name}
        </button>)}
      </div>
      <button className="icon" aria-label="Next styles" onClick={() => scroll(1)}><Icon name="right" /></button>
    </div>
  </section>;
}

export function FilterGallery({ design, assets, layer, change }: {
  design: Design; assets: PortraitAssets; layer: 'portrait' | 'background'; change: (filter?: PhotoFilter) => void;
}) {
  const { background, subject } = design;
  const { fill } = background;
  const selected = layer === 'portrait' ? subject.filter : fill.type === 'photo' ? fill.filter : undefined;
  return <div className="filters">
    <h2>{layer === 'portrait' ? 'Portrait filter' : 'Background photo filter'}
      <button className="plain" disabled={!selected} onClick={() => change()}>Clear filter</button>
    </h2>
    <div className="filter-grid">
      {(Object.keys(photoFilters) as PhotoFilter[]).map(filter => {
        const variant = layer === 'background' && fill.type === 'photo'
          ? { ...design, background: { ...background, fill: { ...fill, filter } } }
          : { ...design, subject: { ...subject, filter } };
        return <button key={filter} aria-pressed={selected === filter} onClick={() => change(selected === filter ? undefined : filter)}>
          <Thumbnail design={variant} assets={assets} />{filter}
        </button>;
      })}
    </div>
  </div>;
}
