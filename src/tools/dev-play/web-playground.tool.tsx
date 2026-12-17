import { useEffect, useRef, useState } from "react";
import ToolLayout from "../../ui/ToolLayout.tsx";
import type { ToolProps } from "../ToolHost.tsx";
import Segmented from "../../ui/Segmented.tsx";
import { Check, Icon } from "../../ui/fields.tsx";
import { CopyBtn, Pane, SaveBtn } from "../../ui/text/kit.tsx";
import { ResetBtn, useSaved } from "../../ui/calc/kit.tsx";
import {
  addLine,
  CodeEditor,
  consoleBridge,
  ConsoleView,
  useDebounced,
  type Level,
  type LogLine,
} from "./common.tsx";

type Tab = "html" | "css" | "js";
interface S {
  html: string;
  css: string;
  js: string;
  tab: Tab;
  live: boolean;
  width: "full" | "768" | "375";
}

const HTML_START: Omit<S, "tab" | "live" | "width"> = {
  html: '<main class="card">\n  <h1>Hello</h1>\n  <p>Edit the HTML, CSS and JavaScript. The preview updates as you type.</p>\n  <button id="go">Count clicks</button>\n</main>\n',
  css: "body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #f4f6f5;\n}\n\n.card {\n  background: white;\n  padding: 2rem;\n  border-radius: 14px;\n  box-shadow: 0 8px 30px rgb(0 0 0 / 0.08);\n  max-width: 28rem;\n}\n\nbutton {\n  font: inherit;\n  padding: 0.5rem 1rem;\n  border-radius: 8px;\n  border: 0;\n  background: #0f766e;\n  color: white;\n}\n",
  js: "let n = 0;\ndocument.getElementById('go').addEventListener('click', (e) => {\n  n++;\n  e.target.textContent = `Clicked ${n} time${n === 1 ? '' : 's'}`;\n  console.log('click', n);\n});\n",
};

const CSS_START: Omit<S, "tab" | "live" | "width"> = {
  html: '<div class="stage">\n  <div class="dot"></div>\n  <div class="dot"></div>\n  <div class="dot"></div>\n</div>\n',
  css: ":root {\n  --size: 22px;\n  --hue: 172;\n}\n\nbody {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: hsl(var(--hue) 30% 96%);\n}\n\n.stage {\n  display: flex;\n  gap: 14px;\n}\n\n.dot {\n  width: var(--size);\n  height: var(--size);\n  border-radius: 50%;\n  background: hsl(var(--hue) 70% 32%);\n  animation: bounce 0.9s ease-in-out infinite alternate;\n}\n\n.dot:nth-child(2) { animation-delay: 0.15s; }\n.dot:nth-child(3) { animation-delay: 0.3s; }\n\n@keyframes bounce {\n  to { transform: translateY(-28px); opacity: 0.5; }\n}\n",
  js: "",
};

const TABS: { value: Tab; label: string }[] = [
  { value: "html", label: "HTML" },
  { value: "css", label: "CSS" },
  { value: "js", label: "JavaScript" },
];

/** One HTML page from the three parts, with the console bridge first. */
export function buildPage(
  s: Pick<S, "html" | "css" | "js">,
  bridge = true,
): string {
  const head = `${bridge ? `<script>${consoleBridge("(function(m){parent.postMessage(m,'*')})")}</script>` : ""}${s.css.trim() ? `<style>\n${s.css}\n</style>` : ""}`;
  const script = s.js.trim()
    ? `<script>\n${s.js.replace(/<\/script/gi, "<\\/script")}\n</script>`
    : "";
  const html = s.html;
  if (/<html[\s>]/i.test(html) || /<head[\s>]/i.test(html)) {
    let page = /<head[\s>]/i.test(html)
      ? html.replace(/<head([^>]*)>/i, `<head$1>${head}`)
      : html.replace(/<html([^>]*)>/i, `<html$1><head>${head}</head>`);
    page = /<\/body>/i.test(page)
      ? page.replace(/<\/body>/i, `${script}</body>`)
      : page + script;
    return page;
  }
  return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n${head}\n</head>\n<body>\n${html}\n${script}\n</body>\n</html>\n`;
}

export default function WebPlayground({ slug }: ToolProps) {
  const css = slug === "css-playground";
  const [s, set, reset] = useSaved<S>(`dev-play-${slug}`, {
    ...(css ? CSS_START : HTML_START),
    tab: css ? "css" : "html",
    live: true,
    width: "full",
  });
  const [doc, setDoc] = useState(() => buildPage(s));
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [runs, setRuns] = useState(0);
  const frame = useRef<HTMLIFrameElement>(null);

  const run = () => {
    setLogs([]);
    setDoc(buildPage(s));
    setRuns((n) => n + 1);
  };
  useDebounced(run, [s.html, s.css, s.js], 450, s.live);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.__sarva) return;
      const { level, text } = e.data as {
        level: Level | "clear";
        text: string;
      };
      setLogs((l) => (level === "clear" ? [] : addLine(l, level, text)));
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);

  const errors = logs.filter((l) => l.level === "error").length;
  const code = s[s.tab];
  return (
    <ToolLayout
      mainLabel="Playground"
      actions={
        <>
          <ResetBtn onClick={reset} />
          <SaveBtn
            text={() => buildPage(s, false)}
            name="page.html"
            label="Save .html"
          />
          <CopyBtn label="Copy page" text={() => buildPage(s, false)} />
          {!s.live && (
            <button type="button" className="btn btn-primary" onClick={run}>
              <Icon d="M7 4v16l13-8z" />
              Run
            </button>
          )}
        </>
      }
      panelTitle="Options"
      panel={
        <>
          <Check
            label="Run as I type"
            checked={s.live}
            onChange={(live) => set({ live })}
          />
          <Segmented
            label="Preview width"
            name="pg-width"
            value={s.width}
            onChange={(width) => set({ width })}
            options={[
              { value: "full", label: "Full" },
              { value: "768", label: "Tablet" },
              { value: "375", label: "Phone" },
            ]}
          />
        </>
      }
    >
      <div className="grid min-h-0 flex-1 gap-3 xl:grid-cols-2">
        <div className="card flex min-h-[420px] min-w-0 flex-col overflow-hidden focus-within:border-accent-strong">
          <div className="flex items-center gap-2 border-b border-line px-2 py-1.5">
            <div className="w-[260px]">
              <Segmented
                label="Editing"
                name="pg-tab"
                hideLabel
                value={s.tab}
                onChange={(tab) => set({ tab })}
                options={TABS}
              />
            </div>
            <span className="ml-auto text-xs text-muted">
              {code.split("\n").length} lines
            </span>
          </div>
          <CodeEditor
            key={s.tab}
            value={code}
            label={`${TABS.find((t) => t.value === s.tab)!.label} code`}
            onChange={(v) => set({ [s.tab]: v } as Partial<S>)}
            onRun={run}
          />
        </div>
        <div className="flex min-h-[420px] min-w-0 flex-col gap-3">
          <div className="card flex min-h-[260px] flex-[3] items-start justify-center overflow-auto bg-surface2 p-0">
            <iframe
              key={runs}
              ref={frame}
              title="Preview"
              sandbox="allow-scripts allow-modals allow-forms allow-popups"
              srcDoc={doc}
              className="h-full min-h-[260px] border-0 bg-white"
              style={{
                width: s.width === "full" ? "100%" : `${s.width}px`,
                maxWidth: "100%",
              }}
              data-preview
            />
          </div>
          {(!css || logs.length > 0) && (
            <Pane
              title="Console"
              info={
                errors ? `${errors} error${errors > 1 ? "s" : ""}` : undefined
              }
              right={
                logs.length ? (
                  <button
                    type="button"
                    className="text-xs text-ink2 hover:text-ink"
                    onClick={() => setLogs([])}
                  >
                    Clear
                  </button>
                ) : undefined
              }
              className="min-h-[120px] flex-[2]"
            >
              <ConsoleView lines={logs} />
            </Pane>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}
