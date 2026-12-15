import { FilterGallery } from './thumbnails.tsx';
import type { PortraitAssets } from './render/canvas.ts';
import { Icon } from './icons.tsx';
import { neutralDetail } from './render/detail.ts';
import { textureBlends, type TextureBlend } from './render/texture.ts';
import { neutralFilm } from './render/film.ts';
import { useId, useState } from 'react';
import { defaultGlow, defaultOffset, defaultOuterOutline, defaultPath, defaultPattern, defaultPhotoFill, defaultShadow, defaultTexture, isCustomPath, neutralColor, type Design, type RGB } from './render/document.ts';

export function Range({ label, value, min, max, step = .01, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void;
}) {
  const id = useId();
  const display = Number(value.toFixed(4));
  return <div className="range">
    <label htmlFor={id}>{label}</label>
    <input key={display} type="number" aria-label={label + ' value'} min={min} max={max} step="any"
      defaultValue={display} onKeyDown={event => {
        if (event.key === 'Escape') event.currentTarget.value = String(display);
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
      }} onBlur={event => {
        const field = event.currentTarget;
        if (field.validity.valid && Number.isFinite(field.valueAsNumber) && field.valueAsNumber !== display) {
          onChange(field.valueAsNumber);
        } else field.value = String(display);
      }} />
    <input id={id} type="range" min={min} max={max} step={step} value={value}
      style={{ backgroundSize: ((value - min) / (max - min)) * 100 + '% 4px, 100% 4px' }}
      onChange={event => onChange(event.target.valueAsNumber)} />
  </div>;
}

function Color({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  return <div className="swatch">
    <label>{label}<input type="color" value={value} onChange={event => change(event.target.value)} /></label>
    <input key={value} aria-label={label + ' hex'} defaultValue={value} maxLength={7}
      onKeyDown={event => {
        if (event.key === 'Escape') event.currentTarget.value = value;
        if (event.key === 'Enter' || event.key === 'Escape') event.currentTarget.blur();
      }} onBlur={event => {
        const next = event.target.value.trim().replace(/^#/, '');
        if (/^[0-9a-f]{6}$/i.test(next)) {
          if (next.toLowerCase() !== value.toLowerCase()) change('#' + next);
        } else event.target.value = value;
      }} />
  </div>;
}

function hex(rgb: RGB) {
  return '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join('');
}

function rgb(value: string): RGB {
  return [1, 3, 5].map(offset => Number.parseInt(value.slice(offset, offset + 2), 16)) as unknown as RGB;
}

type Subject = Design['subject'];
type Background = Design['background'];

export function ColorPanel({ design, assets, change }: {
  design: Design; assets: PortraitAssets; change: (patch: Partial<Subject>) => void;
}) {
  const { subject } = design;
  const color = subject.color ?? neutralColor;
  const film = subject.film ?? neutralFilm;
  const detail = subject.detail ?? neutralDetail;
  const controls = Object.keys(neutralColor) as (keyof typeof neutralColor)[];
  return <>
    <FilterGallery design={design} assets={assets} layer="portrait" change={filter => change({ filter })} />
    <h2>Duotone <button className="plain" onClick={() => change({
      duotone: { ...subject.duotone, strength: subject.duotone.strength ? 0 : 1 },
    })}>{subject.duotone.strength ? 'Use natural colors' : 'Apply duotone'}</button></h2>
    <Color label="Duotone shadow" value={hex(subject.duotone.dark)}
      change={dark => change({ duotone: { ...subject.duotone, dark: rgb(dark) } })} />
    <Color label="Duotone highlight" value={hex(subject.duotone.light)}
      change={light => change({ duotone: { ...subject.duotone, light: rgb(light) } })} />
    <Range label="Duotone strength" value={subject.duotone.strength} min={0} max={1}
      onChange={strength => change({ duotone: { ...subject.duotone, strength } })} />
    <h2>Adjustments <button className="plain" onClick={() => change({ color: neutralColor })}><Icon name="reset" size={15} />Reset</button></h2>
    {controls.map(key => <Range key={key} label={key[0].toUpperCase() + key.slice(1)} value={color[key]}
      min={key === 'grayscale' || key === 'sepia' ? 0 : key === 'exposure' ? -2 : -1}
      max={key === 'exposure' ? 2 : 1} onChange={value => change({ color: { ...color, [key]: value } })} />)}
    <h2>Film and detail <button className="plain" onClick={() => change({ film: neutralFilm, detail: neutralDetail })}><Icon name="reset" size={15} />Reset</button></h2>
    {(Object.keys(neutralFilm) as (keyof typeof neutralFilm)[]).map(key =>
      <Range key={key} label={key[0].toUpperCase() + key.slice(1)} value={film[key]} min={0} max={1}
        onChange={value => change({ film: { ...film, [key]: value } })} />)}
    <Range label="Foreground blur" value={detail.blur} min={0} max={1}
      onChange={blur => change({ detail: { ...detail, blur } })} />
    <Range label="Sharpness" value={detail.sharpness} min={0} max={1}
      onChange={sharpness => change({ detail: { ...detail, sharpness } })} />
  </>;
}

export function EffectsPanel({ subject, change }: { subject: Subject; change: (patch: Partial<Subject>) => void }) {
  const { outline } = subject;
  const shadow = subject.shadow ?? defaultShadow;
  const glow = subject.glow ?? defaultGlow;
  const offset = subject.offset ?? defaultOffset;
  const outerOutline = subject.outerOutline ?? defaultOuterOutline;
  return <>
    <h2>Outline</h2>
    <Color label="Outline color" value={outline.color} change={color => change({ outline: { ...outline, color } })} />
    <Range label="Outline width" value={outline.width} min={0} max={.06} step={.001} onChange={width => change({ outline: { ...outline, width } })} />
    <Range label="Outline opacity" value={outline.opacity} min={0} max={1} onChange={opacity => change({ outline: { ...outline, opacity } })} />
    <Range label="Outline softness" value={outline.softness} min={0} max={.033} step={.001} onChange={softness => change({ outline: { ...outline, softness } })} />
    <h2>Shadow</h2>
    <Color label="Shadow color" value={shadow.color} change={color => change({ shadow: { ...shadow, color } })} />
    <Range label="Shadow opacity" value={shadow.opacity} min={0} max={1} onChange={opacity => change({ shadow: { ...shadow, opacity } })} />
    <Range label="Shadow X offset" value={shadow.x} min={-.16} max={.16} step={.001} onChange={x => change({ shadow: { ...shadow, x } })} />
    <Range label="Shadow Y offset" value={shadow.y} min={-.16} max={.16} step={.001} onChange={y => change({ shadow: { ...shadow, y } })} />
    <Range label="Shadow blur" value={shadow.blur} min={0} max={.1} step={.001} onChange={blur => change({ shadow: { ...shadow, blur } })} />
    <details><summary>Outer glow</summary>
      <Color label="Glow color" value={glow.color} change={color => change({ glow: { ...glow, color } })} />
      <Range label="Glow intensity" value={glow.opacity} min={0} max={1} onChange={opacity => change({ glow: { ...glow, opacity } })} />
      <Range label="Glow radius" value={glow.blur} min={0} max={.1} step={.001} onChange={blur => change({ glow: { ...glow, blur } })} />
    </details>
    <details><summary>Second outline</summary>
      <Color label="Second outline color" value={outerOutline.color} change={color => change({ outerOutline: { ...outerOutline, color } })} />
      <Range label="Second outline width" value={outerOutline.width} min={0} max={.12} step={.001} onChange={width => change({ outerOutline: { ...outerOutline, width } })} />
      <Range label="Second outline opacity" value={outerOutline.opacity} min={0} max={1} onChange={opacity => change({ outerOutline: { ...outerOutline, opacity } })} />
      <Range label="Second outline softness" value={outerOutline.softness} min={0} max={.033} step={.001} onChange={softness => change({ outerOutline: { ...outerOutline, softness } })} />
    </details>
    <details><summary>Offset silhouette</summary>
      <Color label="Silhouette color" value={offset.color} change={color => change({ offset: { ...offset, color } })} />
      <Range label="Silhouette opacity" value={offset.opacity} min={0} max={1} onChange={opacity => change({ offset: { ...offset, opacity } })} />
      <Range label="Silhouette X offset" value={offset.x} min={-.16} max={.16} step={.001} onChange={x => change({ offset: { ...offset, x } })} />
      <Range label="Silhouette Y offset" value={offset.y} min={-.16} max={.16} step={.001} onChange={y => change({ offset: { ...offset, y } })} />
    </details>
  </>;
}

export function ShapePanel({ design, assets, change, choosePhoto }: {
  design: Design; assets: PortraitAssets; change: (edit: (current: Design) => Design) => void; choosePhoto: () => void;
}) {
  const { background, canvasFill } = design;
  const { fill } = background;
  const update = (patch: Partial<Background>) => change(value => ({ ...value, background: { ...value.background, ...patch } }));
  const gradient = fill.type === 'linear' || fill.type === 'radial' ? fill : null;
  return <>
    <label>Shape <select value={background.shape} onChange={event => {
      const shape = event.target.value as Background['shape'];
      update(shape === 'path' ? { shape, path: background.path ?? defaultPath } : { shape });
    }}>
      {['circle', 'ellipse', 'rectangle', 'rounded', 'arch', 'canvas', 'path'].map(shape => <option key={shape} value={shape}>{shape[0].toUpperCase() + shape.slice(1)}</option>)}
    </select></label>
    {background.shape === 'path' && <CustomPath key={background.path}
      initial={background.path ?? defaultPath} apply={path => update({ path })} />}
    <label>Fill <select value={fill.type} onChange={event => {
      const colors = gradient?.stops ?? [{ position: 0, color: '#ffb54e' }, { position: 1, color: '#df93b8' }];
      switch (event.target.value) {
        case 'solid': update({ fill: { type: 'solid', color: colors[0].color } }); break;
        case 'linear': update({ fill: { type: 'linear', angle: 90, stops: colors } }); break;
        case 'radial': update({ fill: { type: 'radial', x: .5, y: .5, radius: .5, stops: colors } }); break;
        case 'photo': update({ fill: defaultPhotoFill }); break;
        case 'texture': update({ fill: defaultTexture }); break;
        case 'pattern': update({ fill: defaultPattern }); break;
        case 'transparent': update({ fill: { type: 'transparent' } }); break;
      }
    }}><option value="solid">Solid</option><option value="linear">Linear gradient</option>
      <option value="radial">Radial gradient</option><option value="pattern">Dot pattern</option><option value="texture">Paper texture</option><option value="photo">Photo</option><option value="transparent">Transparent</option></select></label>
    {fill.type === 'solid' && <>
      <Color label="Fill color" value={fill.color} change={color => update({ fill: { ...fill, color } })} />
      <Range label="Fill opacity" value={fill.opacity ?? 1} min={0} max={1} onChange={opacity => update({ fill: { ...fill, opacity } })} />
    </>}
    {fill.type === 'pattern' && <>
      <Color label="Pattern paper" value={fill.paper} change={paper => update({ fill: { ...fill, paper } })} />
      <Color label="Pattern ink" value={fill.ink} change={ink => update({ fill: { ...fill, ink } })} />
      <Range label="Dot size" value={fill.size} min={.05} max={.95} onChange={size => update({ fill: { ...fill, size } })} />
      <Range label="Dot spacing" value={fill.spacing} min={.015} max={.25} step={.001} onChange={spacing => update({ fill: { ...fill, spacing } })} />
      <Range label="Pattern rotation" value={fill.angle} min={0} max={360} step={1} onChange={angle => update({ fill: { ...fill, angle } })} />
    </>}
    {fill.type === 'texture' && <>
      <Color label="Texture color" value={fill.color} change={color => update({ fill: { ...fill, color } })} />
      <Range label="Texture strength" value={fill.strength} min={0} max={1} onChange={strength => update({ fill: { ...fill, strength } })} />
      <Range label="Texture scale" value={fill.scale} min={.06} max={.8} step={.005} onChange={scale => update({ fill: { ...fill, scale } })} />
      <label>Texture blend <select value={fill.blend} onChange={event => {
        update({ fill: { ...fill, blend: event.target.value as TextureBlend } });
      }}>{textureBlends.map(blend => <option key={blend}>{blend}</option>)}</select></label>
    </>}
    <button data-background-drop title="Click or drop a background photo here" onClick={choosePhoto}><Icon name="Photo" size={17} />Choose background photo</button>
    {fill.type === 'photo' && !assets.backgroundPhoto && <p>Choose a photo to fill the shape.</p>}
    {fill.type === 'photo' && assets.backgroundPhoto && <>
      <FilterGallery design={design} assets={assets} layer="background" change={filter => update({ fill: { ...fill, filter } })} />
      <Range label="Photo fill X" value={fill.x} min={-1} max={1} onChange={x => update({ fill: { ...fill, x } })} />
      <Range label="Photo fill Y" value={fill.y} min={-1} max={1} onChange={y => update({ fill: { ...fill, y } })} />
      <Range label="Photo fill scale" value={fill.scale} min={1} max={4} onChange={scale => update({ fill: { ...fill, scale } })} />
      <Range label="Photo fill blur" value={fill.blur} min={0} max={.1} step={.001} onChange={blur => update({ fill: { ...fill, blur } })} />
    </>}
    {fill.type === 'linear' && <Range label="Gradient angle" value={fill.angle} min={0} max={360} step={1}
      onChange={angle => update({ fill: { ...fill, angle } })} />}
    {fill.type === 'radial' && <>
      <Range label="Gradient center X" value={fill.x} min={0} max={1} onChange={x => update({ fill: { ...fill, x } })} />
      <Range label="Gradient center Y" value={fill.y} min={0} max={1} onChange={y => update({ fill: { ...fill, y } })} />
      <Range label="Gradient radius" value={fill.radius} min={.01} max={2} onChange={radius => update({ fill: { ...fill, radius } })} />
    </>}
    {gradient && <>
      <div className="gradient" style={{ background: 'linear-gradient(to right, ' +
        [...gradient.stops].sort((a, b) => a.position - b.position).map(stop => stop.color + ' ' + stop.position * 100 + '%').join(', ') + ')' }} />
      {gradient.stops.map((stop, index) => <fieldset key={index}>
        <legend>Stop {index + 1}</legend>
        <Color label="Color" value={stop.color} change={color => update({
          fill: { ...gradient, stops: gradient.stops.map((value, i) => i === index ? { ...value, color } : value) },
        })} />
        <Range label="Position" value={stop.position} min={0} max={1} onChange={position => update({
          fill: { ...gradient, stops: gradient.stops.map((value, i) => i === index ? { ...value, position } : value) },
        })} />
        {gradient.stops.length > 2 && <button onClick={() => update({
          fill: { ...gradient, stops: gradient.stops.filter((_, i) => i !== index) },
        })}>Remove stop</button>}
      </fieldset>)}
      <button disabled={gradient.stops.length >= 128} onClick={() => update({ fill: { ...gradient, stops: [...gradient.stops, { position: .5, color: '#ffffff' }] } })}>Add stop</button>
    </>}
    {background.shape !== 'canvas' && <>
      <h2>Shape position</h2>
      <Range label="Shape X" value={background.x} min={-.5} max={1.5} onChange={x => update({ x })} />
      <Range label="Shape Y" value={background.y} min={-.5} max={1.5} onChange={y => update({ y })} />
      <Range label="Shape width" value={background.width} min={.05} max={2} onChange={width => update({ width })} />
      {background.shape !== 'circle' && <Range label="Shape height" value={background.height} min={.05} max={2} onChange={height => update({ height })} />}
      <Range label="Shape rotation" value={background.rotation} min={-180} max={180} step={1} onChange={rotation => update({ rotation })} />
    </>}
    <h2>Canvas</h2>
    <div className="row">
      {Object.entries({ '1:1': 1, '4:5': .8, '9:16': 9 / 16, '16:9': 16 / 9 }).map(([label, ratio]) => {
        return <button key={label} aria-pressed={design.aspectRatio === ratio}
          onClick={() => change(value => ({ ...value, aspectRatio: ratio }))}>{label}</button>;
      })}
    </div>
    <Range label="Aspect ratio" value={design.aspectRatio} min={.25} max={4} step={.01}
      onChange={aspectRatio => change(value => ({ ...value, aspectRatio }))} />
    <label><input type="checkbox" checked={!canvasFill} onChange={event => {
      const transparent = event.target.checked;
      change(value => ({ ...value, canvasFill: transparent ? null : '#ffffff' }));
    }} /> Transparent canvas</label>
    {canvasFill && <Color label="Canvas color" value={canvasFill} change={canvasFill => change(value => ({ ...value, canvasFill }))} />}
  </>;
}

function CustomPath({ initial, apply }: { initial: string; apply: (path: string) => void }) {
  const [draft, setDraft] = useState(initial);
  return <form onSubmit={event => {
    event.preventDefault();
    if (isCustomPath(draft)) apply(draft);
  }}>
    <label>Path data (coordinates from 0 to 1)
      <textarea maxLength={4096} value={draft} onChange={event => setDraft(event.target.value)} />
    </label>
    <button disabled={!isCustomPath(draft) || draft === initial}>Apply path</button>
  </form>;
}
