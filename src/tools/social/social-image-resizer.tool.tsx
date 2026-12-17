import { useEffect, useRef, useState } from "react";
import SingleImageTool, {
  type ImgCtx,
  type RenderInfo,
} from "../../ui/image/SingleImageTool.tsx";
import Segmented from "../../ui/Segmented.tsx";
import { Check, ColorField, Slider } from "../../ui/fields.tsx";
import { ctx2d, makeCanvas } from "../../lib/image/canvas.ts";
import { encodeCanvas, type AnyCanvas } from "../../lib/image/convert.ts";
import { baseName } from "../../lib/format.ts";
import CropBox, { clampRect, startRect } from "../image-edit-size/CropBox.tsx";
import type { Rect } from "../image-edit-size/ops.ts";
import { PRESETS, preset, type Preset } from "../../lib/social/presets.ts";
import { PresetList } from "./common.tsx";

const SLUG_PRESET: Record<string, string> = {
  "social-image-resizer": "ig-square",
  "instagram-post-image": "ig-square",
  "instagram-story-image": "ig-story",
  "x-post-image": "x-post",
  "x-header-image": "x-header",
  "linkedin-post-image": "li-post",
  "linkedin-banner-image": "li-banner",
  "youtube-thumbnail-image": "yt-thumb",
  "youtube-banner-image": "yt-banner",
};
/** Pages for one platform show its sizes first. */
const SLUG_PLATFORM: Record<string, string> = {
  "instagram-post-image": "Instagram",
  "instagram-story-image": "Instagram",
  "x-post-image": "X",
  "x-header-image": "X",
  "linkedin-post-image": "LinkedIn",
  "linkedin-banner-image": "LinkedIn",
  "youtube-thumbnail-image": "YouTube",
  "youtube-banner-image": "YouTube",
};

type Fit = "crop" | "blur" | "color";
interface S {
  preset: string;
  fit: Fit;
  /** Crop frame in full-image pixels, for the current preset's shape. */
  rect: Rect | null;
  bg: string;
  pad: number;
  guides: boolean;
  also: string[];
}

/** The largest frame of a ratio, centred on another frame's centre, inside the image. */
export function frameFor(
  r: Rect | null,
  W: number,
  H: number,
  ratio: number,
): Rect {
  const base = startRect(W, H, ratio);
  if (!r) return base;
  const cx = r.x + r.w / 2;
  const cy = r.y + r.h / 2;
  // Keep about the same zoom: match the area of the old frame.
  const area = r.w * r.h;
  let w = Math.sqrt(area * ratio);
  let h = w / ratio;
  if (w > base.w) [w, h] = [base.w, base.h];
  return clampRect({ x: cx - w / 2, y: cy - h / 2, w, h }, W, H, ratio);
}

export function drawFor(
  src: CanvasImageSource & { width: number; height: number },
  p: Preset,
  s: S,
  scale: number,
  out: { w: number; h: number },
): OffscreenCanvas {
  const c = makeCanvas(out.w, out.h);
  const g = ctx2d(c);
  g.imageSmoothingQuality = "high";
  if (s.fit === "crop") {
    const r = frameFor(
      s.rect
        ? {
            x: s.rect.x * scale,
            y: s.rect.y * scale,
            w: s.rect.w * scale,
            h: s.rect.h * scale,
          }
        : null,
      src.width,
      src.height,
      p.w / p.h,
    );
    g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, out.w, out.h);
    return c;
  }
  if (s.fit === "blur") {
    const k = Math.max(out.w / src.width, out.h / src.height) * 1.08;
    g.filter = `blur(${Math.round(Math.max(out.w, out.h) / 40)}px) brightness(0.85)`;
    g.drawImage(
      src,
      (out.w - src.width * k) / 2,
      (out.h - src.height * k) / 2,
      src.width * k,
      src.height * k,
    );
    g.filter = "none";
  } else {
    g.fillStyle = s.bg;
    g.fillRect(0, 0, out.w, out.h);
  }
  const pad = Math.max(0, Math.min(40, s.pad)) / 100;
  const bw = out.w * (1 - pad * 2);
  const bh = out.h * (1 - pad * 2);
  const k = Math.min(bw / src.width, bh / src.height);
  g.drawImage(
    src,
    (out.w - src.width * k) / 2,
    (out.h - src.height * k) / 2,
    src.width * k,
    src.height * k,
  );
  return c;
}

function render(src: ImageBitmap, s: S, info: RenderInfo): AnyCanvas {
  const p = preset(s.preset);
  const k = info.preview ? Math.min(1, 1000 / Math.max(p.w, p.h)) : 1;
  return drawFor(src, p, s, info.scale, {
    w: Math.round(p.w * k),
    h: Math.round(p.h * k),
  });
}

/** The result with the app's covered and cropped areas drawn over it. */
function Guided({
  canvas,
  p,
  show,
}: {
  canvas: AnyCanvas | null;
  p: Preset;
  show: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !canvas) return;
    el.width = canvas.width;
    el.height = canvas.height;
    el.getContext("2d")!.drawImage(canvas, 0, 0);
  }, [canvas]);
  const keep = p.guides?.filter((g) => g.kind === "rect" && g.keep) ?? [];
  return (
    <figure className="m-0 flex min-w-0 flex-1 flex-col items-center gap-2">
      <div
        className="relative max-h-[62vh] w-full"
        style={{
          aspectRatio: `${p.w} / ${p.h}`,
          maxWidth: `min(100%, calc(62vh * ${p.w / p.h}))`,
        }}
      >
        <canvas
          ref={ref}
          data-preview
          aria-label="Result"
          className="block h-full w-full rounded-md border border-line bg-surface2 shadow-sm"
        />
        {show && p.guides && (
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox={`0 0 ${p.w} ${p.h}`}
            aria-hidden="true"
            data-guides
          >
            {keep.length > 0 && (
              <path
                fillRule="evenodd"
                fill="rgba(0,0,0,0.38)"
                d={`M0 0H${p.w}V${p.h}H0Z ${keep
                  .slice(0, 1)
                  .map((g) =>
                    g.kind === "rect"
                      ? `M${g.x} ${g.y}h${g.w}v${g.h}h${-g.w}Z`
                      : "",
                  )
                  .join(" ")}`}
              />
            )}
            {p.guides.map((g, i) =>
              g.kind === "circle" ? (
                <g key={i}>
                  <circle
                    cx={g.cx}
                    cy={g.cy}
                    r={g.r}
                    fill="rgba(0,0,0,0.35)"
                    stroke="#fff"
                    strokeWidth={p.w / 400}
                    strokeDasharray={`${p.w / 120} ${p.w / 160}`}
                  />
                  <text
                    x={g.cx}
                    y={g.cy}
                    fill="#fff"
                    fontSize={p.w / 50}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontFamily="Inter, sans-serif"
                  >
                    {g.label}
                  </text>
                </g>
              ) : (
                <g key={i}>
                  <rect
                    x={g.x}
                    y={g.y}
                    width={g.w}
                    height={g.h}
                    fill={g.keep ? "none" : "rgba(0,0,0,0.35)"}
                    stroke="#fff"
                    strokeWidth={p.w / 400}
                    strokeDasharray={`${p.w / 120} ${p.w / 160}`}
                  />
                  {g.label && (
                    <text
                      x={g.x + g.w / 2}
                      y={g.keep ? g.y + p.w / 45 : g.y + g.h / 2}
                      fill="#fff"
                      fontSize={Math.min(p.w / 50, g.h / 3)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontFamily="Inter, sans-serif"
                      style={{
                        paintOrder: "stroke",
                        stroke: "rgba(0,0,0,0.5)",
                        strokeWidth: p.w / 600,
                      }}
                    >
                      {g.label}
                    </text>
                  )}
                </g>
              ),
            )}
          </svg>
        )}
      </div>
      <figcaption className="text-[12.5px] text-ink2" data-size>
        {p.platform} {p.name.toLowerCase()} · {p.w}×{p.h}
      </figcaption>
    </figure>
  );
}

function Main({ c }: { c: ImgCtx<S> }) {
  const { bitmap, s, set } = c;
  const p = preset(s.preset);
  const ratio = p.w / p.h;
  useEffect(() => {
    if (
      s.fit === "crop" &&
      (!s.rect || Math.abs(s.rect.w / s.rect.h - ratio) > 0.01)
    )
      set({ rect: frameFor(s.rect, bitmap.width, bitmap.height, ratio) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.preset, s.fit, s.rect]);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
      {s.fit === "crop" &&
        s.rect &&
        Math.abs(s.rect.w / s.rect.h - ratio) <= 0.01 && (
          <div className="min-w-0 flex-1">
            <CropBox
              image={bitmap}
              rect={s.rect}
              ratio={ratio}
              onChange={(rect) => set({ rect })}
            />
          </div>
        )}
      <Guided canvas={c.preview} p={p} show={s.guides} />
    </div>
  );
}

function Panel({ c, first }: { c: ImgCtx<S>; first?: string }) {
  const { s, set, bitmap, runner, output, item } = c;
  const p = preset(s.preset);
  const fmt = output.out === "png" ? "png" : "jpg";
  const [more, setMore] = useState(s.also.length > 0);
  const saveAll = () =>
    runner.run(
      async (progress) => {
        const ids = [s.preset, ...s.also.filter((x) => x !== s.preset)];
        const files = [];
        for (const id of ids) {
          const q = preset(id);
          progress(`${q.platform} ${q.name.toLowerCase()}…`);
          const canvas = drawFor(bitmap, q, { ...s, rect: s.rect }, 1, {
            w: q.w,
            h: q.h,
          });
          const blob = await encodeCanvas(canvas, fmt, {
            quality: output.quality,
            background: s.bg,
          });
          files.push({
            name: `${baseName(item.file.name)} ${q.platform} ${q.name} ${q.w}x${q.h}.${fmt}`.replace(
              /[,/]/g,
              "",
            ),
            blob,
          });
        }
        return files;
      },
      { zipName: `${baseName(item.file.name)} social sizes.zip` },
    );
  return (
    <>
      <PresetList
        value={s.preset}
        first={first}
        onChange={(id) => set({ preset: id })}
      />
      <Segmented
        label="Fit"
        name="sr-fit"
        value={s.fit}
        onChange={(fit) => set({ fit })}
        options={[
          { value: "crop", label: "Crop" },
          { value: "blur", label: "Blur edges" },
          { value: "color", label: "Colour edges" },
        ]}
      />
      {s.fit !== "crop" && (
        <Slider
          label="Space around"
          value={s.pad}
          onChange={(pad) => set({ pad })}
          min={0}
          max={30}
          format={(v) => `${v}%`}
        />
      )}
      {s.fit === "color" && (
        <ColorField
          label="Edge colour"
          value={s.bg}
          onChange={(bg) => set({ bg })}
        />
      )}
      {p.guides && (
        <Check
          label="Show what the app covers"
          checked={s.guides}
          onChange={(guides) => set({ guides })}
        />
      )}
      <Check label="Make other sizes too" checked={more} onChange={setMore} />
      {more && (
        <fieldset
          className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0"
          data-also
        >
          <legend className="sr-only">Also make</legend>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.filter((q) => q.id !== s.preset).map((q) => {
              const on = s.also.includes(q.id);
              return (
                <button
                  key={q.id}
                  type="button"
                  aria-pressed={on}
                  title={`${q.w}×${q.h}`}
                  className={`h-7 rounded-md border px-2 text-[12px] font-medium whitespace-nowrap ${on ? "border-accent-strong bg-accent-soft text-ink" : "border-line-strong bg-surface text-ink2 hover:text-ink"}`}
                  onClick={() =>
                    set({
                      also: on
                        ? s.also.filter((x) => x !== q.id)
                        : [...s.also, q.id],
                    })
                  }
                >
                  {q.platform}{" "}
                  {q.name
                    .toLowerCase()
                    .replace("post, ", "")
                    .replace("post image", "post")}
                </button>
              );
            })}
          </div>
          {s.also.length > 0 && (
            <button
              type="button"
              className="btn mt-1 self-start"
              onClick={saveAll}
              disabled={!!runner.busy}
            >
              Save {s.also.filter((x) => x !== s.preset).length + 1} sizes as a
              ZIP
            </button>
          )}
        </fieldset>
      )}
    </>
  );
}

export default function SocialImageResizer({
  slug = "social-image-resizer",
}: {
  slug?: string;
}) {
  const first = SLUG_PLATFORM[slug];
  return (
    <SingleImageTool<S>
      dropTitle="Drop a picture to size for social media"
      dropHint="JPG, PNG, WebP, HEIC and more. It never leaves your device."
      initial={{
        preset: SLUG_PRESET[slug] ?? "ig-square",
        fit: "crop",
        rect: null,
        bg: "#ffffff",
        pad: 6,
        guides: true,
        also: [],
      }}
      formats={["jpg", "png"]}
      defaultFormat="jpg"
      render={render}
      background={(s) => (s.fit === 'color' ? s.bg : null)}
      outName={(b, s) => {
        const p = preset(s.preset);
        return `${b} ${p.platform} ${p.w}x${p.h}`;
      }}
      main={(c) => <Main c={c} />}
      panel={(c) => <Panel c={c} first={first} />}
      wide
    />
  );
}
