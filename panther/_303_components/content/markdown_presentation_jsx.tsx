// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { createMemo, For, type JSX, Match, Show, Switch } from "solid-js";
import type { CustomMarkdownStyleOptions, ImageMap } from "../deps.ts";
import { parseMarkdown } from "../../_105_markdown/mod.ts";
import type {
  MarkdownInline,
  ParsedMarkdownItem,
} from "../../_105_markdown/mod.ts";
import {
  deriveMarkdownCssVars,
  markdownClasses,
} from "../utils/markdown_tailwind.ts";

export type MarkdownImageRenderer = (
  src: string,
  alt: string,
  // 0-based source line of the image block, for editor↔preview scroll sync.
  line?: number,
) => JSX.Element | undefined;

type Props = {
  markdown: string;
  // Absent → app look (_fixed.css --md-* defaults). Any object (use
  // DOCUMENT_MARKDOWN_DEFAULTS for model defaults) → document style model.
  style?: CustomMarkdownStyleOptions;
  scale?: number;
  images?: ImageMap;
  contentWidth?: string;
  renderImage?: MarkdownImageRenderer;
};

export function MarkdownPresentationJsx(p: Props) {
  const parsedDoc = createMemo(() => parseMarkdown(p.markdown));

  const allStyles = createMemo(() => {
    return {
      "font-size": `${p.scale ?? 1}em`,
      "--md-content-width": p.contentWidth ?? "100%",
      ...deriveMarkdownCssVars(p.style),
    };
  });

  return (
    <div class={markdownClasses(p.style)} style={allStyles()}>
      <ElementsRenderer
        elements={parsedDoc().items}
        images={p.images}
        renderImage={p.renderImage}
      />
    </div>
  );
}

type ElementsRendererProps = {
  elements: ParsedMarkdownItem[];
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

type ListItemElement = ParsedMarkdownItem & { type: "list-item" };

type ListTree = {
  type: "bullet" | "numbered";
  items: { element: ListItemElement; lists: ListTree[] }[];
};

type ElementGroup =
  | { type: "list"; list: ListTree }
  | { type: "single"; element: ParsedMarkdownItem };

// Each list item carries its level, so the items nest under the item before
// them a level up, as each renderer of the model indents them.
function groupElements(elements: ParsedMarkdownItem[]): ElementGroup[] {
  const groups: ElementGroup[] = [];
  let open: { level: number; list: ListTree }[] = [];

  for (const element of elements) {
    if (element.type !== "list-item") {
      open = [];
      groups.push({ type: "single", element });
      continue;
    }
    open = open.filter((o) =>
      o.level < element.level ||
      (o.level === element.level && o.list.type === element.listType)
    );
    const item: ListTree["items"][number] = { element, lists: [] };
    const top = open.at(-1);
    if (top?.level === element.level) {
      top.list.items.push(item);
      continue;
    }
    const list: ListTree = { type: element.listType, items: [item] };
    if (top) {
      top.list.items.at(-1)?.lists.push(list);
    } else {
      groups.push({ type: "list", list });
    }
    open = [...open, { level: element.level, list }];
  }

  return groups;
}

function ElementsRenderer(p: ElementsRendererProps) {
  const groups = createMemo(() => groupElements(p.elements));

  return (
    <For each={groups()}>
      {(group) => (
        <Switch>
          <Match when={group.type === "list" && group.list}>
            {(list) => <ListRenderer list={list()} />}
          </Match>
          <Match when={group.type === "single" && group.element}>
            {(element) => (
              <DocElementRenderer
                element={element()}
                images={p.images}
                renderImage={p.renderImage}
              />
            )}
          </Match>
        </Switch>
      )}
    </For>
  );
}

function ListRenderer(p: { list: ListTree }) {
  const items = () => (
    <For each={p.list.items}>
      {(item) => (
        <li data-line={item.element.line}>
          <InlineContentRenderer content={item.element.content} />
          <For each={item.lists}>{(list) => <ListRenderer list={list} />}</For>
        </li>
      )}
    </For>
  );
  return (
    <Show when={p.list.type === "numbered"} fallback={<ul>{items()}</ul>}>
      <ol>{items()}</ol>
    </Show>
  );
}

type DocElementRendererProps = {
  element: ParsedMarkdownItem;
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

function DocElementRenderer(p: DocElementRendererProps) {
  const headingElement = () =>
    p.element as ParsedMarkdownItem & { type: "heading" };
  const paragraphElement = () =>
    p.element as ParsedMarkdownItem & { type: "paragraph" };
  const blockquoteElement = () =>
    p.element as ParsedMarkdownItem & { type: "blockquote" };
  const tableElement = () =>
    p.element as ParsedMarkdownItem & { type: "table" };
  const imageElement = () =>
    p.element as ParsedMarkdownItem & { type: "image" };

  return (
    <Switch>
      <Match when={p.element.type === "heading" && p.element.level === 1}>
        <h1 data-line={p.element.line}>
          <InlineContentRenderer content={headingElement().content} />
        </h1>
      </Match>
      <Match when={p.element.type === "heading" && p.element.level === 2}>
        <h2 data-line={p.element.line}>
          <InlineContentRenderer content={headingElement().content} />
        </h2>
      </Match>
      <Match when={p.element.type === "heading" && p.element.level === 3}>
        <h3 data-line={p.element.line}>
          <InlineContentRenderer content={headingElement().content} />
        </h3>
      </Match>
      <Match when={p.element.type === "heading" && p.element.level === 4}>
        <h4 data-line={p.element.line}>
          <InlineContentRenderer content={headingElement().content} />
        </h4>
      </Match>
      <Match when={p.element.type === "heading" && p.element.level === 5}>
        <h5 data-line={p.element.line}>
          <InlineContentRenderer content={headingElement().content} />
        </h5>
      </Match>
      <Match when={p.element.type === "heading" && p.element.level === 6}>
        <h6 data-line={p.element.line}>
          <InlineContentRenderer content={headingElement().content} />
        </h6>
      </Match>
      <Match when={p.element.type === "paragraph"}>
        <p data-line={p.element.line}>
          <InlineContentRenderer content={paragraphElement().content} />
        </p>
      </Match>
      <Match when={p.element.type === "image"}>
        <ImageElementRenderer
          src={imageElement().src}
          alt={imageElement().alt}
          width={imageElement().width}
          height={imageElement().height}
          line={imageElement().line}
          images={p.images}
          renderImage={p.renderImage}
        />
      </Match>
      <Match when={p.element.type === "horizontal-rule"}>
        <hr data-line={p.element.line} />
      </Match>
      <Match when={p.element.type === "blockquote"}>
        <blockquote data-line={p.element.line}>
          <ElementsRenderer
            elements={blockquoteElement().items}
            images={p.images}
            renderImage={p.renderImage}
          />
        </blockquote>
      </Match>
      <Match when={p.element.type === "table"}>
        <TableElementRenderer element={tableElement()} />
      </Match>
      <Match when={p.element.type === "code-block"}>
        <pre data-line={p.element.line}>
          <code>
            {(p.element as ParsedMarkdownItem & { type: "code-block" }).code}
          </code>
        </pre>
      </Match>
    </Switch>
  );
}

type ImageElementRendererProps = {
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  line?: number;
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

function ImageElementRenderer(p: ImageElementRendererProps) {
  const customElement = createMemo(() => {
    if (!p.src || !p.renderImage) return undefined;
    return p.renderImage(p.src, p.alt ?? "", p.line);
  });

  const imageFromMap = createMemo(() => {
    if (!p.src || !p.images) return undefined;
    return p.images.get(p.src);
  });

  return (
    <Show when={p.src}>
      <Switch
        fallback={
          <img
            src={p.src}
            alt={p.alt}
            width={p.width}
            height={p.height}
            data-line={p.line}
          />
        }
      >
        <Match when={customElement()}>{customElement()}</Match>
        <Match when={imageFromMap()}>
          {(info) => (
            <img
              src={info().dataUrl}
              alt={p.alt}
              width={info().width ?? p.width}
              height={info().height ?? p.height}
              data-line={p.line}
            />
          )}
        </Match>
      </Switch>
    </Show>
  );
}

type TableElementRendererProps = {
  element: ParsedMarkdownItem & { type: "table" };
};

function TableElementRenderer(p: TableElementRendererProps) {
  const cellStyle = (i: number) => {
    const align = p.element.align?.[i];
    return align ? { "text-align": align } : undefined;
  };
  return (
    <table data-line={p.element.line}>
      <Show when={p.element.header && p.element.header.length > 0}>
        <thead>
          <For each={p.element.header}>
            {(row) => (
              <tr>
                <For each={row}>
                  {(cell, i) => (
                    <th style={cellStyle(i())}>
                      <InlineContentRenderer content={cell.flat()} />
                    </th>
                  )}
                </For>
              </tr>
            )}
          </For>
        </thead>
      </Show>
      <Show when={p.element.rows && p.element.rows.length > 0}>
        <tbody>
          <For each={p.element.rows}>
            {(row) => (
              <tr>
                <For each={row}>
                  {(cell, i) => (
                    <td style={cellStyle(i())}>
                      <InlineContentRenderer content={cell.flat()} />
                    </td>
                  )}
                </For>
              </tr>
            )}
          </For>
        </tbody>
      </Show>
    </table>
  );
}

type InlineContentRendererProps = {
  content: MarkdownInline[];
};

function EmphasizedText(p: {
  text: string;
  style: (MarkdownInline & { type: "code-inline" })["style"];
  code?: boolean;
}) {
  const body = () => p.code ? <code>{p.text}</code> : p.text;
  return (
    <Switch fallback={body()}>
      <Match when={p.style === "bold"}>
        <strong>{body()}</strong>
      </Match>
      <Match when={p.style === "italic"}>
        <em>{body()}</em>
      </Match>
      <Match when={p.style === "bold-italic"}>
        <strong>
          <em>{body()}</em>
        </strong>
      </Match>
    </Switch>
  );
}

function InlineContentRenderer(p: InlineContentRendererProps) {
  return (
    <For each={p.content}>
      {(item) => (
        <Switch fallback={"text" in item ? item.text : undefined}>
          <Match when={item.type === "text"}>
            {(item as MarkdownInline & { type: "text" }).text}
          </Match>
          <Match when={item.type === "bold"}>
            <strong>{(item as MarkdownInline & { type: "bold" }).text}</strong>
          </Match>
          <Match when={item.type === "italic"}>
            <em>{(item as MarkdownInline & { type: "italic" }).text}</em>
          </Match>
          <Match when={item.type === "bold-italic"}>
            <strong>
              <em>
                {(item as MarkdownInline & { type: "bold-italic" }).text}
              </em>
            </strong>
          </Match>
          <Match when={item.type === "link"}>
            <a
              href={(item as MarkdownInline & { type: "link" }).url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <EmphasizedText
                text={(item as MarkdownInline & { type: "link" }).text}
                style={(item as MarkdownInline & { type: "link" }).style}
                code={(item as MarkdownInline & { type: "link" }).code}
              />
            </a>
          </Match>
          <Match when={item.type === "break"}>
            <br />
          </Match>
          <Match when={item.type === "code-inline"}>
            <EmphasizedText
              text={(item as MarkdownInline & { type: "code-inline" }).text}
              style={(item as MarkdownInline & { type: "code-inline" }).style}
              code
            />
          </Match>
        </Switch>
      )}
    </For>
  );
}
