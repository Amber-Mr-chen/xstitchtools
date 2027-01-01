"use client";
import { successEvent, type PatternSource } from "../Analytics";
import { rich } from "./PageParts";
import LiveSample from "./LiveSample";
import { Samples } from "./Samples";
import type { Design } from "@/lib/designs";
import { FabricPreview, PrintPreview, PhotoMark } from "./MakerSections";
import React, { useEffect, useRef, useState } from "react";
import type { NativeRouteProps } from "./registry";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import {
  Container,
  ToolFrame,
  Dropzone,
  PrimaryAction,
  Field,
  Fields,
  Faq,
  Section,
} from "../Layout";
import { compare, type Chart } from "@/lib/chart";
import { uiStringsFor } from "@/lib/ui-strings";
import { loadPattern, type Saved } from "./Patterns";
import { Comparison } from "./Comparison";
import { GuideLinks } from "./Guide";
import { MyFloss, useFloss } from "./Floss";
import { reduceSingles, trimAlpha } from "@/lib/chart";
import { defaults, rows } from "@/lib/chart";
import { readDraft, draftKey } from "./Patterns";
import "./stitch.css";
import { FileLab } from "./ProjectLab";
export default function HomePage({ config, content, route }: NativeRouteProps) {
  const inventory = useFloss();
  const [style, choose] = useState("Photo"),
    [preset, select] = useState("Balanced"),
    [owned, useOwned] = useState(false);
  const s = uiStringsFor("en"),
    input = useRef<HTMLInputElement>(null),
    options = useRef<HTMLDetailsElement>(null);
  const [file, setFile] = useState<File>(),
    [busy, setBusy] = useState(false),
    [over, setOver] = useState(false),
    [error, setError] = useState(false),
    [charts, setCharts] = useState<Chart[]>(),
    [revision, setRevision] = useState(0);
  const [thumbnail, setThumbnail] = useState<string>();
  const [crop, trim] = useState(defaults),
    [size, measure] = useState([0, 0]),
    [draft, resume] = useState(false),
    [reason, explain] = useState("");
  useEffect(() => {
    if (!file) {
      setThumbnail(undefined);
      return;
    }
    const url = URL.createObjectURL(file);
    setThumbnail(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const [settings, setSettings] = useState({
    width: "100",
    first: "12",
    second: "24",
    count: "14",
  });
  const [source, setSource] = useState<PatternSource>("upload");
  const [snapshot, setSnapshot] = useState<{
    file?: File;
    source?: PatternSource;
    settings: typeof settings;
    style?: string;
    preset?: string;
    owned?: boolean;
    crop?: typeof defaults;
  }>();
  const [saved, setSaved] = useState<Saved>(),
    [warning, warn] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("portrait") === "1" && !params.has("pattern"))
      choose("Portrait");
    try {
      resume(!!readDraft());
    } catch {}
    if (params.has("pattern")) {
      try {
        const p = loadPattern(params.get("pattern")!);
        const restored = {
          width: String(p.charts[0].w),
          first: "12",
          second: "24",
          count: String(p.count),
        };
        setSaved(p);
        setCharts(p.charts);
        setSettings(restored);
        setSnapshot({ settings: restored, source: p.source });
      } catch {
        warn(
          "Pattern unavailable in this browser. Open My Patterns to import a backup.",
        );
      }
    } else if (params.has("ct") || params.has("w")) {
      const ct = params.get("ct") || "",
        width = params.get("w") ?? "100";
      if (
        [ct, width].every((v) => /^\d+$/.test(v)) &&
        +ct >= 6 &&
        +ct <= 40 &&
        +width >= 10 &&
        +width <= 160 &&
        params.getAll("ct").length === 1 &&
        params.getAll("w").length <= 1
      ) {
        setSettings((v) => ({ ...v, count: ct, width }));
        if (options.current) options.current.open = true;
      } else
        warn(
          "Invalid fabric count or width. Check settings before generating.",
        );
    }
  }, []);
  const matches =
    snapshot &&
    file === snapshot.file &&
    style === (snapshot.style ?? "Photo") &&
    preset === (snapshot.preset ?? "Balanced") &&
    owned === !!snapshot.owned &&
    settings.width === snapshot.settings.width &&
    settings.first === snapshot.settings.first &&
    settings.second === snapshot.settings.second &&
    (Object.keys(defaults) as (keyof typeof defaults)[]).every(
      (k) => crop[k] === (snapshot.crop ?? defaults)[k],
    ) &&
    Number.isInteger(+settings.count) &&
    +settings.count >= 6 &&
    +settings.count <= 40;
  const height = size[0] ? rows(size[0], size[1], +settings.width, crop) : 0;
  const fit = Math.min(
    160,
    Math.floor(
      (240 * size[0] * (100 - crop.left - crop.right)) /
        (size[1] * (100 - crop.top - crop.bottom)),
    ),
  );
  function reopen() {
    try {
      const p = readDraft(),
        next = {
          width: String(p.charts[0].w),
          count: String(p.count),
          first: "12",
          second: "24",
        };
      setFile(undefined);
      choose("Photo");
      select("Balanced");
      useOwned(false);
      setSaved({ ...p, id: "" });
      setCharts(p.charts);
      setSnapshot({ settings: next, source: p.source });
      setSettings(next);
      trim(defaults);
      setError(false);
      warn("");
      setRevision((v) => v + 1);
    } catch {
      warn("Draft unavailable. Import a backup in My Patterns.");
    }
  }
  function restore() {
    if (!snapshot || busy) return;
    setSource(snapshot.source ?? "upload");
    setFile(snapshot.file);
    choose(snapshot.style ?? "Photo");
    select(snapshot.preset ?? "Balanced");
    useOwned(!!snapshot.owned);
    setSettings(snapshot.settings);
    trim(snapshot.crop ?? defaults);
    setError(false);
    if (input.current) input.current.value = "";
  }
  const state = busy
    ? "working"
    : error
      ? "error"
      : charts
        ? "success"
        : "idle";
  const pending = useRef<File | null>(null);
  const [preparing, prepare] = useState(false);
  const [panel, setPanel] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const revealSample = useRef(false);
  const returnPoint = useRef(0);
  const revealPanel = useRef(false);
  const returnToButton = useRef(false);
  React.useLayoutEffect(() => {
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = smooth ? 'smooth' : 'instant';
    if (revealSample.current && (charts || error || (!preparing && file))) {
      revealSample.current = false;
      const result = document.querySelector(charts ? '.firstCanvas' : '#photo-tools');
      if (result) {
        const r = result.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight)
          window.scrollBy({top: r.top - 24, behavior});
      }
    }
    if (panel && revealPanel.current) {
      revealPanel.current = false;
      const heading = document.querySelector(panel === 'Photo' ? '#photo-tools .panelHeading' : '#pattern-tools .panelHeading');
      if (!heading) return;
      const r = heading.getBoundingClientRect();
      if (r.bottom + 112 > innerHeight || r.top < 0)
        window.scrollBy({top: r.top - Math.min(96, innerHeight * .16), behavior});
    } else if (!panel && returnToButton.current) {
      returnToButton.current = false;
      const el = trigger.current;
      if (!el?.isConnected) return;
      el.focus({preventScroll:true});
      const top = el.getBoundingClientRect().top;
      if (Math.abs(top - returnPoint.current) > 2)
        window.scrollBy({top: top - Math.max(0, Math.min(returnPoint.current, innerHeight - el.offsetHeight)), behavior:'instant'});
    }
  }, [panel, charts, error, preparing, file]);
  function togglePanel(name: string, button?: HTMLButtonElement) {
    if (button && name) {
      trigger.current = button;
      returnPoint.current = button.getBoundingClientRect().top;
      revealPanel.current = true;
    }
    if (!name && !automatic && !busy) {
      if (!matches || error) restore();
      returnToButton.current = true;
    }
    setPanel(name);
  }
  const [automatic, auto] = useState(false);
  const replacement = useRef<HTMLInputElement>(null);
  const preserve = useRef<(() => void) | null>(null);
  const activePalette = useRef(0);
  function startOver() {
    if (busy || automatic || preparing || !confirm("Return to upload? The original photo and undo history will be cleared. Save a backup first if you need to keep your work.")) return;
    window.dispatchEvent(new Event("xstitch:flush"));
    try { resume(!!readDraft()); } catch { resume(false); }
    sampleRequest.current = false;
    pending.current = null;
    activePalette.current = 0;
    setCharts(undefined); setSnapshot(undefined); setSaved(undefined);
    setPanel(""); setFile(undefined); setThumbnail(undefined); measure([0, 0]);
    setSettings({width:"100", first:"12", second:"24", count:"14"});
    setSource("upload"); choose("Photo"); select("Balanced"); useOwned(false); trim(defaults);
    setError(false); explain(""); warn("");
    if (options.current) options.current.open = false;
    const url = new URL(location.href);
    if (url.searchParams.has("pattern")) {
      url.searchParams.delete("pattern");
      history.replaceState(history.state, "", url);
    }
    if (input.current) input.current.value = "";
    requestAnimationFrame(() => input.current?.focus({preventScroll: true}));
  }
  const loading = preparing && !error && !charts;
  const showTools = panel === "Photo" || (!automatic && (!matches || error));
  useEffect(() => {
    if (!automatic || busy || !file || !size[0]) return;
    if (!height || height > 240 || (owned && !inventory.ids.length)) {
      auto(false); setPanel("Photo"); return;
    }
    const timer = setTimeout(() => { void run().finally(() => auto(false)); }, 280);
    return () => clearTimeout(timer);
  }, [automatic, settings, file, size, busy]);
  const designFiles = useRef(new WeakMap<File, Design>());
  // Sample without smoothing so a hard-edged logo doesn't acquire extra shades.
  function flatArtwork(img: HTMLImageElement) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const ctx = c.getContext("2d");
    if (!ctx) return false;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, 64, 64);
    const data = ctx.getImageData(0, 0, 64, 64).data;
    const shades = new Set<number>();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 8) continue;
      shades.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
      if (shades.size > 32) return false;
    }
    return shades.size > 0;
  }
  const sampleRequest = useRef(false);
  async function tryPhoto(event: React.MouseEvent<HTMLButtonElement>) {
    if (sampleRequest.current || busy) return;
    revealSample.current = !!event.currentTarget.closest('.makerSections');
    sampleRequest.current = true;
    try {
      const res = await fetch("/images/chelsea.png");
      if (!res.ok) throw Error();
      const blob = await res.blob();
      if (sampleRequest.current)
        pick(
          new File([blob], s.sampleFile + ".png", { type: "image/png" }),
          "sample",
        );
    } catch {
      if (sampleRequest.current) {
        explain("Sample unavailable. Choose a photo or try again.");
        setError(true);
      }
    } finally {
      sampleRequest.current = false;
    }
  }
  function pick(f?: File, origin: PatternSource = "upload", replace = false) {
    if (!f || busy || preparing) return;
    if (origin !== 'sample') revealSample.current = false;
    sampleRequest.current = false;
    if (
      !["image/jpeg", "image/webp", "image/png"].includes(f.type) &&
      !(f.type === "" && /\.(jpe?g|webp|png)$/i.test(f.name))
    ) {
      explain("Choose a JPEG, PNG or WebP image.");
      setError(true);
      return;
    }
    if (charts && replace) {
      if (!confirm(saved ? "Save a copy in My Patterns and generate a new chart from this photo? Your edits will stay in the saved copy." : s.replace)) return;
      auto(true);
      activePalette.current = 0;
      choose("Photo"); select("Balanced"); useOwned(false);
      setSettings(v => ({...v, width: "100", first:"12", second:"24"}));
    }
    pending.current = charts ? null : f;
    setThumbnail(undefined);
    prepare(!charts);

    setSource(origin);
    setFile(f);
    measure([0, 0]);
    trim(defaults);
    explain("");
    setError(false);
  }
  useEffect(() => {
    if (!file || file !== pending.current || !size[0] || busy) return;
    pending.current = null;
    if (!charts && height > 0 && height <= 240)
      void run().finally(() => prepare(false));
    else prepare(false);
  }, [file, size, busy]);
  async function run() {
    if (busy) return;
    if (!file) {
      input.current?.click();
      return;
    }
    const values = [
        settings.width,
        settings.first,
        settings.second,
        settings.count,
      ].map(Number),
      [width, a, b, ct] = values;
    if (
      !values.every(Number.isInteger) ||
      width < 10 ||
      width > 160 ||
      Math.min(a, b) < 2 ||
      Math.max(a, b) > 48 ||
      ct < 6 ||
      ct > 40
    ) {
      explain(
        "Choose a width of 10–160 stitches, 2–48 colors per palette and 6–40 ct fabric. Use whole numbers.",
      );
      setError(true);
      options.current!.open = true;
      return;
    }
    if (!height || height > 240 || (owned && !inventory.ids.length)) return;
    if (charts && !automatic && !confirm(s.replace)) return;
    if (
      !charts &&
      draft &&
      !confirm(
        "Replace the last local draft? Save it as a named pattern first to keep it.",
      )
    ) {
      if (preparing) {
        setFile(undefined); setThumbnail(undefined); measure([0, 0]);
        choose("Photo");
        if (input.current) input.current.value = "";
      }
      return;
    }
    setError(false);
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      const raw = compare(
        img,
        width,
        [a, b],
        240,
        crop,
        !["Photo", "Portrait"].includes(style),
        owned ? inventory.ids : [],
      );
      const result =
        preset === "Easy stitch" && style === "Photo"
          ? raw.map((c) => reduceSingles(c, 6).chart)
          : raw;
      if (saved) {
        try {
          if (!preserve.current) throw Error();
          preserve.current();
        } catch {
          explain("Could not save a copy. Your chart is unchanged. Close this panel and export a backup in My projects.");
          setError(true);
          return;
        }
      }
      setSaved(undefined);
      warn("");
      const design = designFiles.current.get(file);
      setCharts(design ? result.map((c) => ({ ...c, design })) : result);
      if (!automatic) activePalette.current = 0;
      setPanel("");
      setSnapshot({ file, settings, source, crop, style, preset, owned });
      successEvent("pattern_generated", source);
      setRevision((v) => v + 1);
      options.current!.open = false;
    } catch (err) {
      explain(
        err instanceof Error && err.message === "empty"
          ? "No visible stitches. Lower the transparency cutoff or choose another image."
          : "Cannot read this image. Choose a valid JPEG, PNG or WebP.",
      );
      setError(true);
    } finally {
      URL.revokeObjectURL(url);
      setBusy(false);
    }
  }
  return (
    <>
      <SiteHeader config={config} route={route} />
      <main id="main">
        <Container>
          <section
            id="tool"
            onKeyDown={event => {
              if (event.key !== "Escape" || event.defaultPrevented || busy || automatic || !charts || !(showTools || panel)) return;
              if (event.currentTarget.querySelector(".loupe.expanded") || (event.target as HTMLElement).closest("select, input, textarea")) return;
              event.preventDefault();
              togglePanel("");
            }}
            className={`home-tool studioStart ${charts ? `studioWork quickResult${showTools ? " withTools" : ""}` : loading ? "quickWait" : file ? "studioSetup" : ""}`}
            data-capability="stitch-pair"
            data-operation="stitch-pair"
            data-state={state}
          >
            <h1>Photo to <span>cross stitch</span> pattern</h1>
              <p className="xsIntro">
                Turn a photo into a free printable chart. Compare tricky
                stitches and see which DMC threads to buy.
              </p>
            <div role="status" aria-live="polite" className="quickStatus">
              {loading ? "Making your pattern…" : charts && matches ? "Your pattern is ready." : ""}
            </div>
            {charts && <input hidden type="file" ref={replacement} accept="image/jpeg,image/png,image/webp" aria-label="Replacement photo" onChange={e=>{pick(e.target.files?.[0],"upload",true);e.target.value="";}} />}
            <ToolFrame
              id="maker"
              label={content.h1}
              state={state}
              error={error ? "image_error" : undefined}
              input={
                <div className="job" id="photo-tools" inert={loading}>
                  {charts && <div className="panelHeading"><h2>Photo &amp; crop</h2><button disabled={busy} onClick={() => togglePanel("")}>Close</button></div>}
                  <div
                    className="uploadTarget"
                    onClick={(e) => {
                      if (
                        !file &&
                        !charts &&
                        !(e.target as Element).closest("label,input")
                      )
                        input.current?.click();
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setOver(true);
                    }}
                    onDragLeave={() => setOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setOver(false);
                      pick(e.dataTransfer.files[0]);
                    }}
                  >
                    <Dropzone
                      className="photo-drop"
                      over={over}
                      choose={loading ? "Generating…" : s.choose}
                      file={
                        <input
                          type="file"
                          ref={input}
                          data-tool-input="photo"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={busy}
                          onChange={(e) => {
                            pick(e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      }
                    >
                      {thumbnail && (
                        <img
                          src={thumbnail}
                          onError={() => {
                            prepare(false); auto(false);
                            pending.current = null;
                            measure([0, 0]);
                            explain(
                              "Cannot read this image. Choose a valid JPEG, PNG or WebP.",
                            );
                            setError(true);
                          }}
                          onLoad={(e) => {
                            if (
                              file &&
                              pending.current === file &&
                              source === "upload" &&
                              style === "Photo" &&
                              flatArtwork(e.currentTarget)
                            )
                              choose("Illustration");
                            measure([
                              e.currentTarget.naturalWidth,
                              e.currentTarget.naturalHeight,
                            ]);
                          }}
                          width={90}
                          height={60}
                          style={{ objectFit: "contain" }}
                          alt="Selected photo"
                        />
                      )}
                      {(!file || loading) && !charts && <PhotoMark />}
                      <strong>{loading ? s.drop : file?.name || s.drop}</strong>
                      {(!file || loading) && !charts && <small>JPEG, PNG or WebP</small>}
                    </Dropzone>
                  </div>
                  {(!file || loading) && (
                    <button
                      data-shipsite-example="photo"
                      className="sample"
                      onClick={tryPhoto}
                    >
                      {s.sample}
                    </button>
                  )}

                  {warning && <p role="alert">{warning}</p>}
                  {file && (
                    <div className="setup">
                      <label>
                        Image type
                        <select
                          disabled={busy}
                          value={style}
                          onChange={(e) => choose(e.target.value)}
                        >
                          {[
                            "Photo",
                            "Portrait",
                            "Illustration",
                            "Logo",
                            "Pixel art",
                            "Line art",
                          ].map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Pattern style
                        <select
                          disabled={busy}
                          value={preset}
                          onChange={(e) => {
                            const v = e.target.value;
                            select(v);
                            const [first, second] =
                              v === "Easy stitch"
                                ? ["8", "12"]
                                : v === "Balanced"
                                  ? ["12", "24"]
                                  : ["24", "48"];
                            setSettings({ ...settings, first, second });
                          }}
                        >
                          {["Easy stitch", "Balanced", "High detail"].map(
                            (x) => (
                              <option key={x}>{x}</option>
                            ),
                          )}
                        </select>
                      </label>
                      <small>
                        {style === "Portrait"
                          ? "Crop around the face. Automatic cleanup is off to preserve highlights."
                          : style === "Photo"
                            ? preset === "Easy stitch"
                              ? "Fewer shades with automatic cleanup. Check fine details."
                              : "Smooth shading for photos."
                            : "Sharp edges without blended border colors."}
                      </small>
                    </div>
                  )}
                  {!charts && file && <MyFloss stock={inventory} />}
                  {file && (
                    <label className="useStock">
                      <input
                        type="checkbox"
                        checked={owned}
                        disabled={busy}
                        onChange={(e) => useOwned(e.target.checked)}
                      />{" "}
                      Use my floss for palette 2
                    </label>
                  )}
                  {owned && file && (
                    <small>
                      {inventory.ids.length
                        ? "Uses owned shades only. Check quantities after generating."
                        : "Add at least one shade to My floss first."}
                    </small>
                  )}
                  {saved && !file && (
                    <p>
                      Editing {saved.name}. Only the charts were saved. Choose a
                      photo to generate a new pair.
                    </p>
                  )}

                  {file && thumbnail && size[0] > 0 && (
                    <div className="xsPhoto">
                      <b>
                        {settings.width} × {height} stitches · {settings.count}{" "}
                        ct
                      </b>
                      {height > 240 && (
                        <div role="alert">
                          This photo exceeds 240 rows. Crop it below{" "}
                          {fit >= 10 && (
                            <>
                              or{" "}
                              <button
                                onClick={() => {
                                  setSettings({
                                    ...settings,
                                    width: String(fit),
                                  });
                                  setError(false);
                                }}
                              >
                                Auto fit · {fit} ×{" "}
                                {rows(size[0], size[1], fit, crop)}
                              </button>
                            </>
                          )}
                          .
                        </div>
                      )}
                      <details>
                        <summary>Crop &amp; transparency</summary>
                        <div className="xsMask">
                          <img
                            alt="Crop area"
                            src={thumbnail}
                            style={{
                              clipPath: `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`,
                            }}
                          />
                        </div>
                        {(
                          ["left", "right", "top", "bottom", "alpha"] as const
                        ).map((k) => (
                          <label key={k}>
                            {k === "alpha" ? "Ignore opacity up to" : k}{" "}
                            {k === "alpha"
                              ? `${crop.alpha}/255`
                              : `${crop[k]}%`}
                            <input
                              type="range"
                              min={0}
                              max={k === "alpha" ? 254 : 49}
                              value={crop[k]}
                              onChange={(e) =>
                                trim({ ...crop, [k]: +e.target.value })
                              }
                            />
                          </label>
                        ))}
                        <small>
                          Set the cutoff to 0 to keep faint edges. Applied when
                          you compare.
                        </small>
                        <button
                          disabled={busy}
                          onClick={(e) => {
                            const img =
                              e.currentTarget.parentElement!.querySelector(
                                "img",
                              );
                            if (img?.naturalWidth)
                              trim(trimAlpha(img, crop.alpha));
                          }}
                        >
                          Trim transparent edges
                        </button>
                        <button onClick={() => trim(defaults)}>
                          Reset crop and cutoff
                        </button>
                      </details>
                    </div>
                  )}
                  <details hidden={!file && !charts} ref={options}>
                    <summary>{s.more}</summary>
                    <Fields columns={2}>
                      {(["width", "first", "second", "count"] as const).map(
                        (k, i) => (
                          <Field key={k} label={s[k]} htmlFor={k}>
                            <input
                              type="number"
                              data-tool-input={k}
                              id={k}
                              min={[10, 2, 2, 6][i]}
                              max={[160, 48, 48, 40][i]}
                              value={settings[k]}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  [k]: e.target.value,
                                })
                              }
                            />
                          </Field>
                        ),
                      )}
                    </Fields>
                  </details>
                  {file && (
                    <PrimaryAction
                      data-tool-primary="true"
                      data-jtbd-action="stitch-pair"
                      data-tool-run="stitch-pair"
                      disabled={
                        !size[0] ||
                        busy ||
                        height > 240 ||
                        (owned && !inventory.ids.length)
                      }
                      aria-disabled={
                        !size[0] ||
                        busy ||
                        height > 240 ||
                        (owned && !inventory.ids.length)
                      }
                      aria-busy={busy}
                      onClick={run}
                    >
                      {busy ? s.busy : charts ? "Apply changes" : s.run}
                    </PrimaryAction>
                  )}
                  {error && <p role="alert">{reason || s.error}</p>}
                  {charts && <button type="button" className="panelEnd" disabled={busy} onClick={()=>togglePanel('')}>Close crop &amp; style ↑</button>}
                  {!charts && (
                    <small>
                      {file && !loading
                        ? s.rights
                        : "No sign-in. Your photo stays on this device."}
                    </small>
                  )}
                </div>
              }
              result={
                charts && snapshot ? (
                  <Comparison
                    preserve={preserve}
                    panel={showTools ? "Photo" : panel}
                    customize={togglePanel}
                    startOver={startOver}
                    limits={[+settings.first, +settings.second]}
                    start={activePalette.current}
                    maxWidth={Math.max(10, Math.min(160, fit))}
                    changePhoto={() => replacement.current?.click()}
                    adjust={(width, colors, index) => {
                      activePalette.current = index;
                      setSettings(v => ({...v, width: String(width), [index ? "second" : "first"]: String(colors)}));
                      setPanel(""); auto(true);
                    }}
                    fabric={value => setSettings(v => ({...v, count: String(value)}))}
                    inventory={inventory}
                    photo={snapshot.file === file ? thumbnail : undefined}
                    crop={crop}
                    source={snapshot.source}
                    saved={saved}
                    key={revision}
                    charts={charts}
                    count={Number(
                      matches ? settings.count : snapshot.settings.count,
                    )}
                    s={s}
                    locked={busy || automatic || !matches}
                    generating={busy || automatic}
                    restore={restore}
                  />
                ) : undefined
              }
            />
            {!charts && draft && (
              <div className="xsResume" inert={loading} role="group" aria-label="Saved draft">
                <button type="button" onClick={reopen}>Resume last draft</button>
                <button type="button" onClick={() => {
                  if (!confirm("Remove this draft from this browser?")) return;
                  try {
                    localStorage.removeItem(draftKey);
                    resume(false);
                    input.current?.focus({preventScroll: true});
                  } catch {
                    warn("Couldn’t remove this draft. Check your browser’s storage settings.");
                  }
                }}>Discard draft</button>
              </div>
            )}
            {charts && (
              <p>
                <a href="/contact/">
                  Finished stitching? Share feedback on colors, thread use or printing
                </a>
              </p>
            )}
          </section>
          {!file && !charts && (
            <div className="makerSections">
              <section className="exampleRow">
                <div>
                  <h2>See the stitches up close</h2>
                  <p>
                    Slide across the photo to see the pattern. Switch between 12
                    and 24 colors to compare the detail in the eyes and fur.
                  </p>
                  <p className="tip">
                    For a clear result, choose a close-up with good lighting and
                    a simple background.
                  </p>
                  <button className="textAction" onClick={tryPhoto}>
                    Make this pattern <span aria-hidden>→</span>
                  </button>
                </div>
                <LiveSample s={s} />
              </section>
              <Samples
                onPick={(f, id) => {
                  designFiles.current.set(f, id);
                  setSettings((v) => ({
                    ...v,
                    width: "100",
                    first: "24",
                    second: "36",
                  }));
                  revealSample.current = true;
                  pick(f, "sample");
                  choose("Photo");
                }}
              />
              <PrintPreview />
              <FabricPreview />
            </div>
          )}
          {!file && !charts && (
            <>
              <FileLab meters={inventory.meters} />
              <MyFloss stock={inventory} />
            </>
          )}
          <details className="tutorial">
            <summary>Photo tips, printing help &amp; FAQs</summary>
            {content.sections.map((section: any, index) => {
              const last = index === content.sections.length - 1;
              return (
                <React.Fragment key={section.id}>
                  {last && content.faq?.length ? (
                    <Section id="faq" title={s.questions} showPageIndex={false}>
                      <Faq
                        items={content.faq.map((f) => ({
                          ...f,
                          answer: rich(f.answer),
                        }))}
                      />
                    </Section>
                  ) : null}
                  <Section id={section.id} title={section.title} showPageIndex={false}>
                    {last ? (
                      <a href="#tool">Back to pattern maker</a>
                    ) : (
                      <p>{rich(section.body)}</p>
                    )}
                    {section.steps?.length ? (
                      <ol className="instructions">
                        {section.steps.map(
                          (
                            step: { title: string; body: string },
                            i: number,
                          ) => (
                            <li key={i}>
                              <strong>{step.title}</strong> {rich(step.body)}
                            </li>
                          ),
                        )}
                      </ol>
                    ) : null}
                  </Section>
                </React.Fragment>
              );
            })}
          </details>
          {!charts && (
            <details className="tutorial">
              <summary>Calculators &amp; more tools</summary>
              <GuideLinks />
            </details>
          )}
          {route.lastModified && (
            <p className="ss-container">
              <small>
                Last updated:{" "}
                <time itemProp="dateModified" dateTime={route.lastModified}>
                  {route.lastModified}
                </time>
              </small>
            </p>
          )}
        </Container>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
