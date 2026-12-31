"use client";
import { successEvent, type PatternSource } from "../Analytics";
import { rich } from "./PageParts";
import LiveSample from "./LiveSample";
import { Samples } from "./Samples";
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
    crop === (snapshot.crop ?? defaults) &&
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
  function pick(f?: File, origin: PatternSource = "upload") {
    if (!f || busy) return;
    setSource(origin);
    setFile(f);
    measure([0, 0]);
    trim(defaults);
    explain("");
    setError(false);
  }
  async function run() {
    if (busy) return;
    if (!file) {
      input.current?.click();
      return;
    }
    const values = Object.values(settings).map(Number),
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
    if (charts && !confirm(s.replace)) return;
    if (
      !charts &&
      draft &&
      !confirm(
        "Replace the last local draft? Save it as a named pattern first to keep it.",
      )
    )
      return;
    setError(false);
    setBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      await new Promise((r) => setTimeout(r, 70));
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
      setSaved(undefined);
      warn("");
      setCharts(result);
      requestAnimationFrame(() =>
        document
          .querySelector(".comparison")
          ?.scrollIntoView({ block: "start" }),
      );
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
            className={`home-tool ${charts ? "studioWork" : file ? "studioSetup" : "studioStart"}`}
            data-capability="stitch-pair"
            data-operation="stitch-pair"
            data-state={state}
          >
            <h1>
              {charts ? (
                "Your pattern"
              ) : file ? (
                "Set up your pattern"
              ) : (
                <>
                  Photo to <span>cross stitch</span>
                </>
              )}
            </h1>
            {!charts && !file && (
              <p className="xsIntro">
                Make a printable pattern with a DMC thread list. Free, with no
                sign-in. Your photo stays on this device.
              </p>
            )}
            {!charts && !file && <LiveSample s={s} />}
            {!charts && draft && (
              <div className="xsResume">
                <button onClick={reopen}>Resume last draft</button>
                <button
                  onClick={() => {
                    if (confirm("Remove this draft from this browser?")) {
                      localStorage.removeItem(draftKey);
                      resume(false);
                    }
                  }}
                >
                  Discard draft
                </button>
              </div>
            )}
            <ToolFrame
              id="maker"
              label={content.h1}
              state={state}
              error={error ? "image_error" : undefined}
              input={
                <div className="job">
                  {charts && <h2>Pattern settings</h2>}
                  <div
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
                      choose={s.choose}
                      file={
                        <input
                          type="file"
                          ref={input}
                          data-tool-input="photo"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={busy}
                          onChange={(e) => pick(e.target.files?.[0])}
                        />
                      }
                    >
                      {thumbnail && (
                        <img
                          src={thumbnail}
                          onError={() => {
                            measure([0, 0]);
                            explain(
                              "Cannot read this image. Choose a valid JPEG, PNG or WebP.",
                            );
                            setError(true);
                          }}
                          onLoad={(e) =>
                            measure([
                              e.currentTarget.naturalWidth,
                              e.currentTarget.naturalHeight,
                            ])
                          }
                          width={90}
                          height={60}
                          style={{ objectFit: "contain" }}
                          alt="Selected photo"
                        />
                      )}
                      <strong>{file?.name || s.drop}</strong>
                    </Dropzone>
                  </div>
                  {!file && (
                    <button
                      data-shipsite-example="photo"
                      className="sample"
                      onClick={async () => {
                        try {
                          const res = await fetch("/images/chelsea.png");
                          if (!res.ok) throw Error();
                          pick(
                            new File(
                              [await res.blob()],
                              s.sampleFile + ".png",
                              { type: "image/png" },
                            ),
                            "sample",
                          );
                        } catch {
                          setError(true);
                        }
                      }}
                    >
                      {s.sample}
                    </button>
                  )}
                  {!file && !charts && (
                    <Samples
                      onPick={(f, style) => {
                        pick(f, "sample");
                        choose(style);
                      }}
                    />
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
                  {(file || charts) && <MyFloss stock={inventory} />}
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
                      {busy ? s.busy : s.run}
                    </PrimaryAction>
                  )}
                  {error && <p role="alert">{reason || s.error}</p>}
                  {!charts && <small>{s.rights}</small>}
                </div>
              }
              result={
                charts && snapshot ? (
                  <Comparison
                    inventory={inventory}
                    photo={matches ? thumbnail : undefined}
                    crop={crop}
                    source={snapshot.source}
                    saved={saved}
                    key={revision}
                    charts={charts}
                    count={Number(
                      matches ? settings.count : snapshot.settings.count,
                    )}
                    s={s}
                    locked={busy || !matches}
                    generating={busy}
                    restore={restore}
                  />
                ) : undefined
              }
            />
            {charts && (
              <p>
                <a href="/contact/">
                  How did your pattern turn out? Send feedback
                </a>
              </p>
            )}
          </section>
          {!file && !charts && <MyFloss stock={inventory} />}
          <details className="tutorial">
            <summary>Photo tips, printing help &amp; FAQs</summary>
            {content.sections.map((section: any, index) => {
              const last = index === content.sections.length - 1;
              return (
                <React.Fragment key={section.id}>
                  {last && content.faq?.length ? (
                    <Section id="faq" title={s.questions}>
                      <Faq
                        items={content.faq.map((f) => ({
                          ...f,
                          answer: rich(f.answer),
                        }))}
                      />
                    </Section>
                  ) : null}
                  <Section id={section.id} title={section.title}>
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
