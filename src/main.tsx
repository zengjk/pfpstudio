import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createHistory, editHistory, redoHistory, undoHistory } from './history.ts';
import { emptyRefinement, refinedAssets, type BaseMatte, type Point, type Stroke } from './render/refinement.ts';
import { createRoot } from 'react-dom/client';
import { decodeImage, decodePhoto } from './assets.ts';
import { layer, render, type PortraitAssets } from './render/canvas.ts';
import { demoPortrait } from './render/demo.ts';
import { defaultPhotoFill, sunsetPop, type Design } from './render/document.ts';
import { encodeBaseMatte, readProject, restoreAssets, writeProject } from './storage.ts';
import { alphaBounds, fitPortrait } from './render/framing.ts';
import { shiftPalette } from './palette.ts';
import { templates } from './templates.ts';
import { invertPalette, readLibrary, storeLibrary, type TemplateLibrary } from './template-library.ts';
import { ColorPanel, EffectsPanel, Range, ShapePanel } from './inspector.tsx';
import { snapPosition, transformPose, type Pose } from './gesture.ts';
import { encodeImage, type ExportFormat } from './render/export.ts';
import type { MattingStage } from './matting/session.ts';
import './styles.css';

const sample = demoPortrait();
const tools = ['Photo', 'Cutout', 'Shape', 'Color', 'Effects', 'Templates', 'Export'] as const;
type Tool = typeof tools[number];
type MatteStatus = 'idle' | 'loading' | 'ready' | 'manual';
const cutoutStageText: Record<MattingStage, string> = {
  model: 'Downloading cutout model…',
  engine: 'Starting cutout engine…',
  cutout: 'Cutting out subject on this device…',
};

function App() {
  const [history, setHistory] = useState(() => createHistory({ design: sunsetPop, refinement: emptyRefinement }));
  const { design, refinement } = history.current;
  const group = useRef<string | undefined>(undefined);
  const nextGroup = useRef(0);
  const gesture = useRef<{
    points: Map<number, Point>; start: Point[]; subject: Pose; latest: Pose | null; group: string;
  } | null>(null);
  const [pose, setPose] = useState<Pose | null>(null);
  const [snap, setSnap] = useState(false);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [selectingSubject, setSelectingSubject] = useState(false);
  const [brush, setBrush] = useState<Stroke['mode'] | null>(null);
  const [brushRadius, setBrushRadius] = useState(.035);
  const [brushSoftness, setBrushSoftness] = useState(.4);
  const [draft, setDraft] = useState<Stroke | null>(null);
  const activeStroke = useRef<{ pointer: number; stroke: Stroke } | null>(null);
  const [fittingFace, setFittingFace] = useState(false);
  const faceRequest = useRef<AbortController | null>(null);
  const [assets, setAssets] = useState<PortraitAssets>(sample);
  const [tool, setTool] = useState<Tool>('Photo');
  const [status, setStatus] = useState<MatteStatus>('idle');
  const [cutoutStage, setCutoutStage] = useState<MattingStage>();
  const [message, setMessage] = useState('');
  const [storageStatus, setStorageStatus] = useState<'opening' | 'ready' | 'unavailable'>('opening');
  const [saved, setSaved] = useState(false);
  const [view, setView] = useState<'design' | 'before' | 'foreground' | 'matte'>('design');
  const [size, setSize] = useState(1024);
  const [format, setFormat] = useState<ExportFormat>('image/png');
  const [customSize, setCustomSize] = useState(1536);
  const [exporting, setExporting] = useState(false);
  const exportRunning = useRef(false);
  const retainedSources = useRef(new Set<ImageBitmap>());
  const pendingClose = useRef(new Set<ImageBitmap>());
  const [quality, setQuality] = useState(.92);
  const [library, setLibrary] = useState(readLibrary);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [avatar, setAvatar] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const projectPicker = useRef<HTMLInputElement>(null);
  const cameraPicker = useRef<HTMLInputElement>(null);
  const backgroundPicker = useRef<HTMLInputElement>(null);
  const backgroundRequest = useRef<AbortController | null>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const generation = useRef<AbortController | null>(null);
  const editedAssets = useMemo(() => refinedAssets(assets, refinement, draft), [assets, refinement, draft]);

  useEffect(() => () => faceRequest.current?.abort(), [assets.source]);

  useEffect(() => {
    const request = new AbortController();
    void (async () => {
      try {
        const previous = await readProject();
        if (previous && !request.signal.aborted) {
          const photo = await restoreAssets(previous, sample);
          if (request.signal.aborted) {
            if (photo.source instanceof ImageBitmap) photo.source.close();
            photo.backgroundPhoto?.image.close();
            return;
          }
          setAssets(photo);
          setHistory(createHistory({ design: previous.design, refinement: previous.refinement }));
          setSaved(true);
        }
        if (!request.signal.aborted) setStorageStatus('ready');
      } catch {
        if (!request.signal.aborted) setStorageStatus('unavailable');
      }
    })();
    return () => request.abort();
  }, []);

  useEffect(() => {
    if (storageStatus !== 'ready') return;
    const request = new AbortController();
    let started = false;
    async function save() {
      if (started || request.signal.aborted) return;
      started = true;
      try {
        const original = assets.original;
        const matte = original ? await encodeBaseMatte(assets.matte) : undefined;
        await writeProject({ version: 1, design, refinement, original, matte, background: assets.backgroundPhoto?.original }, request.signal);
        if (!request.signal.aborted) setSaved(true);
      } catch {
        if (!request.signal.aborted) setStorageStatus('unavailable');
      }
    }
    function flushWhenHidden() {
      if (document.visibilityState === 'hidden') void save();
    }
    const timeout = window.setTimeout(save, 200);
    document.addEventListener('visibilitychange', flushWhenHidden);
    setSaved(false);
    return () => {
      request.abort();
      window.clearTimeout(timeout);
      document.removeEventListener('visibilitychange', flushWhenHidden);
    };
  }, [storageStatus, assets, design, refinement]);

  useEffect(() => {
    const source = assets.source;
    return () => {
      if (!(source instanceof ImageBitmap)) return;
      if (retainedSources.current.has(source)) pendingClose.current.add(source);
      else source.close();
    };
  }, [assets.source]);

  useEffect(() => {
    const source = assets.backgroundPhoto?.image;
    return () => {
      if (!source) return;
      if (retainedSources.current.has(source)) pendingClose.current.add(source);
      else source.close();
    };
  }, [assets.backgroundPhoto?.image]);

  async function importBackground(file: File) {
    backgroundRequest.current?.abort();
    const request = new AbortController();
    backgroundRequest.current = request;
    setMessage('');
    try {
      const image = await decodeImage(file);
      if (request.signal.aborted) {
        image.close();
        return;
      }
      setAssets(value => ({ ...value, backgroundPhoto: { image, original: file } }));
      setDesign(value => value.background.fill.type === 'photo' ? value : {
        ...value, background: { ...value.background, fill: defaultPhotoFill },
      });
    } catch (error) {
      if (!request.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not open the background photo.');
    }
  }

  function setDesign(edit: (design: Design) => Design) {
    const editGroup = group.current;
    setHistory(value => editHistory(value, { ...value.current, design: edit(value.current.design) }, editGroup));
  }

  function viewportPoint(event: ReactPointerEvent<HTMLCanvasElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  }

  function finishPose(event: ReactPointerEvent<HTMLCanvasElement>, commit: boolean) {
    const active = gesture.current;
    if (!active?.points.has(event.pointerId)) return;
    active.points.delete(event.pointerId);
    if (commit && active.points.size) {
      active.start = [...active.points.values()];
      active.subject = active.latest ?? active.subject;
      return;
    }
    gesture.current = null;
    setPose(null);
    setGuides({});
    const result = active.latest;
    if (!commit || !result) return;
    setHistory(value => editHistory(value, {
      ...value.current,
      design: { ...value.current.design, subject: { ...value.current.design.subject, ...result } },
    }, active.group));
  }

  function brushPoint(event: ReactPointerEvent<HTMLCanvasElement>): Point {
    const bounds = event.currentTarget.getBoundingClientRect();
    const ratio = assets.width / assets.height;
    const w = Math.min(1, ratio);
    const h = Math.min(1, 1 / ratio);
    return {
      x: Math.min(2, Math.max(-1, ((event.clientX - bounds.left) / bounds.width - (1 - w) / 2) / w)),
      y: Math.min(2, Math.max(-1, ((event.clientY - bounds.top) / bounds.height - (1 - h) / 2) / h)),
    };
  }

  function finishStroke(event: ReactPointerEvent<HTMLCanvasElement>, commit: boolean) {
    const active = activeStroke.current;
    if (active?.pointer !== event.pointerId) return;
    activeStroke.current = null;
    setDraft(null);
    if (!commit) return;
    setHistory(value => editHistory(value, {
      ...value.current,
      refinement: {
        ...value.current.refinement,
        strokes: [...value.current.refinement.strokes, active.stroke],
      },
    }));
  }

  function refine(patch: Partial<typeof emptyRefinement>) {
    const editGroup = group.current;
    setHistory(value => editHistory(value, {
      ...value.current,
      refinement: { ...value.current.refinement, ...patch },
    }, editGroup));
  }

  async function extract(photo: PortraitAssets, request: AbortController) {
    setCutoutStage(undefined);
    setStatus('loading');
    try {
      const { modnet } = await import('./matting/instance.ts');
      const matte = await modnet.segment(photo, request.signal, setCutoutStage);
      if (request.signal.aborted) return;
      setAssets(value => ({ ...value, matte }));
      setStatus('ready');
    } catch (error) {
      if (request.signal.aborted) return;
      setStatus('manual');
      setMessage(error instanceof Error ? error.message : 'Automatic cutout could not run.');
    }
  }

  async function importPhoto(file: File) {
    faceRequest.current?.abort();
    generation.current?.abort();
    const request = new AbortController();
    generation.current = request;
    setMessage('');
    setStatus('idle');
    try {
      const photo = await decodePhoto(file);
      if (request.signal.aborted) {
        photo.source.close();
        return;
      }
      activeStroke.current = null;
      gesture.current = null;
      setDraft(null);
      setPose(null);
      setGuides({});
      setAssets(value => ({ ...photo, backgroundPhoto: value.backgroundPhoto }));
      setHistory(value => createHistory({ ...value.current, refinement: emptyRefinement }));
      setView('design');
      if (photo.hasAlpha) setStatus('manual');
      else await extract(photo, request);
    } catch (error) {
      if (!request.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not read this image.');
    }
  }

  useEffect(() => {
    function keyboardHistory(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.defaultPrevented ||
          activeStroke.current || gesture.current) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select'))) return;
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        setHistory(key === 'y' || event.shiftKey ? redoHistory : undoHistory);
      }
    }
    window.addEventListener('keydown', keyboardHistory);
    return () => window.removeEventListener('keydown', keyboardHistory);
  }, []);

  const importCurrent = useRef(importPhoto);
  importCurrent.current = importPhoto;
  useEffect(() => {
    function paste(event: ClipboardEvent) {
      const file = Array.from(event.clipboardData?.files ?? []).find(item => item.type.startsWith('image/'));
      if (file) {
        event.preventDefault();
        void importCurrent.current(file);
      }
    }
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);

  useEffect(() => {
    const canvas = preview.current;
    if (!canvas) return;
    if (view === 'design') {
      render(pose ? { ...design, subject: { ...design.subject, ...pose } } : design, editedAssets, 512, canvas);
    } else {
      canvas.width = 512;
      canvas.height = 512;
      const scale = 512 / Math.max(assets.width, assets.height);
      const width = assets.width * scale;
      const height = assets.height * scale;
      const context = canvas.getContext('2d');
      if (!context) return;
      const x = (512 - width) / 2;
      const y = (512 - height) / 2;
      context.drawImage(assets.source, x, y, width, height);
      if (view === 'matte') {
        context.globalCompositeOperation = 'source-in';
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, 512, 512);
      }
      if (view === 'matte' || view === 'foreground') {
        context.globalCompositeOperation = 'destination-in';
        context.drawImage(editedAssets.matte, x, y, width, height);
      }
      context.globalCompositeOperation = 'source-over';
    }
  }, [design, assets, editedAssets, view, storageStatus, pose]);

  function updateLibrary(next: TemplateLibrary) {
    setLibrary(next);
    try {
      storeLibrary(next);
    } catch {
      setMessage('The template library could not be saved on this device.');
    }
  }

  async function frameFace() {
    if (faceRequest.current) return;
    const request = new AbortController();
    faceRequest.current = request;
    setFittingFace(true);
    setMessage('');
    try {
      const { modnet } = await import('./matting/instance.ts');
      const bounds = await modnet.detectFace(assets, request.signal);
      if (request.signal.aborted) return;
      if (!bounds) {
        setMessage('No face was found. Try Fit visible portrait.');
        return;
      }
      setDesign(value => ({
        ...value,
        subject: { ...value.subject, ...fitPortrait(bounds, value.subject, value.aspectRatio, assets.width, assets.height, .32, .38) },
      }));
      setView('design');
    } catch (error) {
      if (!request.signal.aborted) setMessage(error instanceof Error ? error.message : 'Face detection failed.');
    } finally {
      if (faceRequest.current === request) {
        faceRequest.current = null;
        setFittingFace(false);
      }
    }
  }

  function frameVisiblePortrait() {
    const ratio = 256 / Math.max(editedAssets.width, editedAssets.height);
    const width = Math.max(1, Math.round(editedAssets.width * ratio));
    const height = Math.max(1, Math.round(editedAssets.height * ratio));
    const raster = layer(width, height);
    raster.drawImage(editedAssets.source, 0, 0, width, height);
    raster.globalCompositeOperation = 'destination-in';
    raster.drawImage(editedAssets.matte, 0, 0, width, height);
    const bounds = alphaBounds(raster.getImageData(0, 0, width, height));
    if (!bounds) {
      setMessage('The portrait mask is empty.');
      return;
    }
    setDesign(value => ({
      ...value,
      subject: { ...value.subject, ...fitPortrait(bounds, value.subject, value.aspectRatio, editedAssets.width, editedAssets.height) },
    }));
    setView('design');
  }

  function subject(patch: Partial<Design['subject']>) {
    setDesign(value => ({ ...value, subject: { ...value.subject, ...patch } }));
  }

  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }

  async function saveProjectFile() {
    try {
      const { packProject } = await import('./project-file.ts');
      const original = assets.original;
      const matte = original ? await encodeBaseMatte(assets.matte) : undefined;
      download(await packProject({ version: 1, design, refinement, original, matte, background: assets.backgroundPhoto?.original }), 'portrait.pfp');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the project file.');
    }
  }

  async function openProjectFile(file: File) {
    faceRequest.current?.abort();
    backgroundRequest.current?.abort();
    generation.current?.abort();
    const request = new AbortController();
    generation.current = request;
    setStatus('idle');
    try {
      const { unpackProject } = await import('./project-file.ts');
      const project = await unpackProject(file);
      const photo = await restoreAssets(project, sample);
      if (request.signal.aborted) {
        if (photo.source instanceof ImageBitmap) photo.source.close();
        photo.backgroundPhoto?.image.close();
        return;
      }
      activeStroke.current = null;
      gesture.current = null;
      setAssets(photo);
      setHistory(createHistory({ design: project.design, refinement: project.refinement }));
      setDraft(null);
      setPose(null);
      setGuides({});
      setView('design');
      setMessage('');
    } catch (error) {
      if (!request.signal.aborted) setMessage(error instanceof Error ? error.message : 'Could not open the project file.');
    }
  }

  async function exportImage(mode: 'download' | 'clipboard' | 'templates' = 'download') {
    if (exportRunning.current) return;
    setMessage('');
    const resolution = size || customSize;
    if (!Number.isInteger(resolution) || resolution < 64 || resolution > 2048) {
      setMessage('Enter a longest edge from 64 to 2048 pixels.');
      return;
    }
    exportRunning.current = true;
    if (editedAssets.source instanceof ImageBitmap) retainedSources.current.add(editedAssets.source);
    if (editedAssets.backgroundPhoto) retainedSources.current.add(editedAssets.backgroundPhoto.image);
    setExporting(true);
    try {
      if (mode === 'clipboard') {
        if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
          throw new Error('Clipboard export is unavailable in this browser.');
        }
        // Start the clipboard write inside the click's activation window.
        await navigator.clipboard.write([new ClipboardItem({
          'image/png': Promise.resolve().then(() => encodeImage(design, editedAssets, resolution, 'image/png', quality)),
        })]);
        setMessage('Copied PNG to the clipboard.');
      } else if (mode === 'templates') {
        const { encodeTemplatePack } = await import('./render/batch.ts');
        setMessage(`Exporting 0 of ${templates.length} templates…`);
        const pack = await encodeTemplatePack(templates, editedAssets, resolution, format, quality,
          (completed, total) => setMessage(`Exporting ${completed} of ${total} templates…`));
        download(pack, `pfp-studio-templates-${resolution}.zip`);
        setMessage(`Exported ${templates.length} templates.`);
      } else {
        const blob = await encodeImage(design, editedAssets, resolution, format, quality);
        download(blob, `pfp-studio-${resolution}.${format === 'image/jpeg' ? 'jpg' : 'png'}`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not export the image.');
    } finally {
      retainedSources.current.clear();
      for (const source of pendingClose.current) source.close();
      pendingClose.current.clear();
      exportRunning.current = false;
      setExporting(false);
    }
  }

  if (storageStatus === 'opening') return <main className="opening" role="status">Opening PFP Studio…</main>;

  return (
    <main className="studio"
      onPointerDownCapture={event => {
        if (event.target instanceof HTMLInputElement && event.target.type === 'range') {
          group.current = `range-${nextGroup.current++}`;
        }
      }}
      onPointerUpCapture={() => { group.current = undefined; }}
      onPointerCancelCapture={() => { group.current = undefined; }}
      onBlurCapture={() => { group.current = undefined; }}
      onDragOver={event => event.preventDefault()} onDrop={event => {
      event.preventDefault();
      if (event.dataTransfer.files[0]) void importPhoto(event.dataTransfer.files[0]);
    }}>
      <header><strong>PFP Studio</strong><span>{design.name}</span>
        <button disabled={!history.past.length || !!draft} onClick={() => setHistory(undoHistory)}>Undo</button>
        <button disabled={!history.future.length || !!draft} onClick={() => setHistory(redoHistory)}>Redo</button>
        <button onClick={() => setTool('Export')}>Export</button></header>
      <nav aria-label="Editor tools">
        {tools.map(item => <button key={item} aria-pressed={tool === item} onClick={() => setTool(item)}>{item}</button>)}
      </nav>
      <section className="viewport" aria-label="Canvas">
        <div className="canvas-region">
          <div className={avatar && view === 'design' ? 'paper avatar' : 'paper'}
            style={{ width: `min(100cqw, calc(100cqh * ${view === 'design' ? design.aspectRatio : 1}), 640px)` }}>
          <canvas ref={preview} aria-label="Portrait preview" className={(brush || selectingSubject) && view === 'matte' ? 'painting' : tool === 'Photo' && view === 'design' ? 'transforming' : ''}
            onPointerDown={event => {
              if (event.button !== 0) return;
              if (tool === 'Photo' && view === 'design') {
                if ((gesture.current?.points.size ?? 0) >= 2) return;
                const active = gesture.current ?? {
                  points: new Map<number, Point>(),
                  start: [],
                  subject: design.subject,
                  latest: null,
                  group: `pose-${nextGroup.current++}`,
                };
                event.currentTarget.setPointerCapture(event.pointerId);
                active.points.set(event.pointerId, viewportPoint(event));
                active.start = [...active.points.values()];
                active.subject = active.latest ?? design.subject;
                gesture.current = active;
                return;
              }
              if (selectingSubject && view === 'matte') {
                const point = brushPoint(event);
                if (point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1) {
                  refine({ selection: point });
                  setSelectingSubject(false);
                }
                return;
              }
              if (!brush || view !== 'matte' || activeStroke.current) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              const stroke = { mode: brush, radius: brushRadius, softness: brushSoftness, points: [brushPoint(event)] };
              activeStroke.current = { pointer: event.pointerId, stroke };
              setDraft(stroke);
            }}
            onPointerMove={event => {
              const movement = gesture.current;
              if (movement?.points.has(event.pointerId)) {
                movement.points.set(event.pointerId, viewportPoint(event));
                const bounds = event.currentTarget.getBoundingClientRect();
                const next = transformPose(movement.subject, movement.start, [...movement.points.values()], bounds.width, bounds.height);
                const aligned = snap && movement.points.size === 1
                  ? snapPosition(next, design.background, bounds.width, bounds.height)
                  : { pose: next, guides: {} };
                movement.latest = aligned.pose;
                setPose(aligned.pose);
                setGuides(aligned.guides);
                return;
              }
              const active = activeStroke.current;
              if (active?.pointer !== event.pointerId) return;
              const point = brushPoint(event);
              active.stroke = { ...active.stroke, points: [...active.stroke.points, point] };
              setDraft(active.stroke);
            }}
            onPointerUp={event => { finishStroke(event, true); finishPose(event, true); }}
            onPointerCancel={event => { finishStroke(event, false); finishPose(event, false); }}
            onLostPointerCapture={event => { finishStroke(event, false); finishPose(event, false); }}
          />
          {guides.x !== undefined && <span aria-hidden="true" className="guide guide-x" style={{ left: `${guides.x * 100}%` }} />}
          {guides.y !== undefined && <span aria-hidden="true" className="guide guide-y" style={{ top: `${guides.y * 100}%` }} />}
          </div>
        </div>
        <label><input type="checkbox" checked={avatar} onChange={event => setAvatar(event.target.checked)} /> Circle preview</label>
      </section>
      <aside aria-label={tool}>
        <h1>{tool}</h1>
        <p className="operation-status" role="status">{message || (status === 'loading'
          ? cutoutStage ? cutoutStageText[cutoutStage] : 'Preparing local cutout…'
          : status === 'ready' ? 'Cutout ready' : '')}</p>
        {status === 'loading' && <button onClick={() => { generation.current?.abort(); setStatus('manual'); }}>Cancel</button>}
        <input hidden ref={picker} data-portrait-photo type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void importPhoto(file);
        }} />
        <input hidden ref={cameraPicker} type="file" accept="image/*" capture="user" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void importPhoto(file);
        }} />
        <input hidden ref={backgroundPicker} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif" data-background-photo onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void importBackground(file);
        }} />
        <input hidden ref={projectPicker} type="file" accept=".pfp" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          if (file) void openProjectFile(file);
        }} />
        {tool === 'Photo' && <>
          <button onClick={() => picker.current?.click()}>Choose photo</button>
          <button className="camera-control" onClick={() => cameraPicker.current?.click()}>Take photo</button>
          <button onClick={() => projectPicker.current?.click()}>Open project</button>
          <p>Drop or paste a JPEG, PNG or WebP. A transparent cutout skips automatic processing.</p>
          <Range label="Horizontal position" value={design.subject.x} min={-1} max={2} onChange={x => subject({ x })} />
          <Range label="Vertical position" value={design.subject.y} min={-1} max={2} onChange={y => subject({ y })} />
          <Range label="Scale" value={design.subject.scale} min={.1} max={4} onChange={scale => subject({ scale })} />
          <Range label="Rotation" value={design.subject.rotation} min={-180} max={180} step={1} onChange={rotation => subject({ rotation })} />
          <button onClick={() => subject({ flipX: !design.subject.flipX })}>Flip horizontal</button>
          <button onClick={() => subject({ flipY: !design.subject.flipY })}>Flip vertical</button>
          <label><input type="checkbox" checked={snap} onChange={event => setSnap(event.target.checked)} /> Snap to center and shape bounds</label>
          <button disabled={fittingFace || status === 'loading'} onClick={() => void frameFace()}>{fittingFace ? 'Finding face…' : 'Fit face'}</button>
          <button onClick={frameVisiblePortrait}>Fit visible portrait</button>
          <button onClick={() => subject({ x: .5, y: .5 })}>Center</button>
          <button onClick={() => subject({ x: .5 })}>Center horizontally</button>
          <button onClick={() => subject({ y: .5 })}>Center vertically</button>
        </>}
        {tool === 'Cutout' && <>
          <label>Preview <select value={view} onChange={event => setView(event.target.value as typeof view)}>
            <option value="design">Design</option><option value="before">Original</option><option value="foreground">Foreground</option><option value="matte">Alpha</option>
          </select></label>
          <button disabled={!assets.original || status === 'loading'} onClick={() => {
            generation.current?.abort();
            const request = new AbortController();
            generation.current = request;
            setMessage('');
            void extract(assets, request);
          }}>Run automatic cutout</button>
          <label>Clipping <select value={design.subject.clip} onChange={event => subject({ clip: event.target.value as Design['subject']['clip'] })}>
            <option value="free">Free</option><option value="full">Full shape</option><option value="top">Top pop-out</option><option value="bottom">Bottom pop-out</option>
            <option value="left">Left pop-out</option><option value="right">Right pop-out</option><option value="angle">Angled pop-out</option>
          </select></label>
          <label>Base mask <select value={refinement.base ?? 'automatic'}
            onChange={event => {
              setSelectingSubject(false);
              refine({ base: event.target.value as BaseMatte, selection: undefined });
              setView('matte');
            }}>
            <option value="automatic">Imported or automatic</option>
            <option value="full">Full image</option>
            <option value="empty">Empty mask</option>
          </select></label>
          <button aria-pressed={selectingSubject} disabled={(refinement.base ?? 'automatic') !== 'automatic'} onClick={() => {
            setBrush(null);
            setSelectingSubject(!selectingSubject);
            setView('matte');
          }}>Select connected subject</button>
          {selectingSubject && <p>Tap a subject in the alpha preview.</p>}
          {refinement.selection && <button onClick={() => refine({ selection: undefined })}>Show all subjects</button>}
          <button disabled={!refinement.strokes.length} onClick={() => refine({ strokes: [] })}>Clear brush strokes</button>
          <div className="brush-tools">
            {(['erase', 'restore'] as const).map(mode => <button key={mode} aria-pressed={brush === mode} onClick={() => {
              setSelectingSubject(false);
              setBrush(mode);
              setView('matte');
            }}>{mode === 'erase' ? 'Erase' : 'Restore'}</button>)}
          </div>
          <Range label="Brush radius" value={brushRadius} min={.005} max={.15} step={.005} onChange={setBrushRadius} />
          <Range label="Brush softness" value={brushSoftness} min={0} max={1} onChange={setBrushSoftness} />
          <Range label="Feather" value={refinement.feather} min={0} max={.025} step={.001} onChange={feather => refine({ feather })} />
          <Range label="Edge contraction" value={refinement.contraction} min={0} max={.02} step={.001} onChange={contraction => refine({ contraction })} />
          {design.subject.clip === 'angle' && <Range label="Clipping angle" value={design.subject.clipAngle ?? 45} min={0} max={360} step={1}
            onChange={clipAngle => subject({ clipAngle })} />}
          <Range label="Pop-out boundary" value={design.subject.boundary} min={0} max={1} onChange={boundary => subject({ boundary })} />
        </>}
        {tool === 'Shape' && <ShapePanel design={design} change={setDesign} choosePhoto={() => backgroundPicker.current?.click()} />}
        {tool === 'Color' && <ColorPanel subject={design.subject} change={subject} />}
        {tool === 'Effects' && <EffectsPanel subject={design.subject} change={subject} />}
        {tool === 'Templates' && <>
          <label><input type="checkbox" checked={favoritesOnly} onChange={event => setFavoritesOnly(event.target.checked)} /> Favorites only</label>
          <div className="templates">
            {[...templates.map(preset => ({ id: preset.name, design: preset })), ...library.custom]
              .filter(({ id }) => !favoritesOnly || library.favorites.includes(id))
              .map(({ id, design: preset }) => {
                const favorite = library.favorites.includes(id);
                return <div key={id} className="template-card">
                  <button aria-pressed={design.name === preset.name} onClick={() => { setDesign(() => preset); setView('design'); }}>
                    <Thumbnail design={preset} assets={editedAssets} />
                    {preset.name}
                  </button>
                  <button className="favorite" aria-label={`Favorite ${preset.name}`} aria-pressed={favorite}
                    onClick={() => updateLibrary({
                      ...library,
                      favorites: favorite ? library.favorites.filter(value => value !== id) : [...library.favorites, id],
                    })}>{favorite ? '★' : '☆'}</button>
                </div>;
              })}
          </div>
          <fieldset className="palette-options">
            <legend>Palette variations</legend>
            {[-60, 60, 180].map(degrees => {
              const variant = shiftPalette(design, degrees);
              return <button key={degrees} onClick={() => setDesign(() => variant)}>
                <Thumbnail design={variant} assets={editedAssets} />
                {degrees > 0 ? '+' : ''}{degrees}°
              </button>;
            })}
          </fieldset>
          <button disabled={design.background.fill.type !== 'linear' && design.background.fill.type !== 'radial'}
            onClick={() => setDesign(invertPalette)}>Reverse gradient palette</button>
          <form onSubmit={event => {
            event.preventDefault();
            const name = templateName.trim();
            if (!name) return;
            updateLibrary({ ...library, custom: [...library.custom, { id: crypto.randomUUID(), design: { ...design, name } }] });
            setTemplateName('');
          }}>
            <label>Template name<input value={templateName} maxLength={160} onChange={event => setTemplateName(event.target.value)} /></label>
            <button disabled={!templateName.trim()}>Save as template</button>
          </form>
        </>}
        {tool === 'Export' && <>
          <label>Format <select value={format} onChange={event => setFormat(event.target.value as ExportFormat)}><option value="image/png">PNG</option><option value="image/jpeg">JPEG</option></select></label>
          <label>Longest edge <select value={size} onChange={event => setSize(Number(event.target.value))}>
            {[512, 1024, 2048].map(value => <option key={value}>{value}</option>)}
            <option value={0}>Custom</option>
          </select></label>
          {size === 0 && <label>Custom longest edge<input type="number" min={64} max={2048}
            value={Number.isNaN(customSize) ? '' : customSize} onChange={event => setCustomSize(event.target.valueAsNumber)} /></label>}
          {format === 'image/jpeg' && <Range label="JPEG quality" value={quality} min={.1} max={1} onChange={setQuality} />}
          <button disabled={exporting} onClick={() => void exportImage()}>Download</button>
          <button disabled={exporting} onClick={() => void exportImage('clipboard')}>Copy PNG</button>
          <button disabled={exporting} onClick={() => void exportImage('templates')}>Download 12 templates as ZIP</button>
          <button disabled={exporting} onClick={() => void saveProjectFile()}>Save editable project</button>
        </>}
        <p className="save-status">{storageStatus === 'unavailable' ? 'Local storage unavailable' : saved ? 'Saved on this device' : 'Saving locally…'}</p>
      </aside>
    </main>
  );
}

function Thumbnail({ design, assets }: { design: Design; assets: PortraitAssets }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) render(design, assets, 112, ref.current);
  }, [design, assets]);
  return <canvas ref={ref} aria-hidden="true" />;
}

createRoot(document.getElementById('root')!).render(<App />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const scope = new URL(import.meta.env.BASE_URL, document.baseURI);
  void navigator.serviceWorker.register(new URL('sw.js', scope)).catch(() => {
    // The editor still works when this browser disallows offline caching.
  });
}
