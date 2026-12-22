// Copyright 2023-2026, Tim Roberton. MIT license.
//
// ⚠️  EXTERNAL LIBRARY - Auto-synced from timroberton-panther
// ⚠️  DO NOT EDIT - Changes will be overwritten on next sync

import { createMemo, For, type JSX, Match, Show, Switch } from "solid-js";
import type { CustomMarkdownStyleOptions, ImageMap } from "../deps.ts";
import { parseMarkdown } from "../../_105_markdown/mod.ts";
import type {
  MarkdownInline,
  ParsedMarkdownBlock,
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
      <MarkdownBlocksRenderer
        blocks={parsedDoc().blocks}
        images={p.images}
        renderImage={p.renderImage}
      />
    </div>
  );
}

type MarkdownBlocksRendererProps = {
  blocks: ParsedMarkdownBlock[];
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

function MarkdownBlocksRenderer(p: MarkdownBlocksRendererProps) {
  return (
    <For each={p.blocks}>
      {(block) => (
        <MarkdownBlockRenderer
          block={block}
          images={p.images}
          renderImage={p.renderImage}
        />
      )}
    </For>
  );
}

type ListRendererProps = {
  list: ParsedMarkdownBlock & { type: "list" };
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

function ListRenderer(p: ListRendererProps) {
  const items = () => (
    <For each={p.list.items}>
      {(item) => (
        <li data-line={item.line}>
          <MarkdownBlocksRenderer
            blocks={item.blocks}
            images={p.images}
            renderImage={p.renderImage}
          />
        </li>
      )}
    </For>
  );
  const start = () =>
    p.list.listType === "numbered" && p.list.start !== 1
      ? p.list.start
      : undefined;
  return (
    <Show when={p.list.listType === "numbered"} fallback={<ul>{items()}</ul>}>
      <ol start={start()}>{items()}</ol>
    </Show>
  );
}

type MarkdownBlockRendererProps = {
  block: ParsedMarkdownBlock;
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

function MarkdownBlockRenderer(p: MarkdownBlockRendererProps) {
  const headingBlock = () =>
    p.block as ParsedMarkdownBlock & { type: "heading" };
  const paragraphBlock = () =>
    p.block as ParsedMarkdownBlock & { type: "paragraph" };
  const listBlock = () => p.block as ParsedMarkdownBlock & { type: "list" };
  const blockquoteBlock = () =>
    p.block as ParsedMarkdownBlock & { type: "blockquote" };
  const tableBlock = () => p.block as ParsedMarkdownBlock & { type: "table" };
  const imageBlock = () => p.block as ParsedMarkdownBlock & { type: "image" };

  return (
    <Switch>
      <Match when={p.block.type === "heading" && p.block.level === 1}>
        <h1 data-line={p.block.line}>
          <InlineContentRenderer content={headingBlock().content} />
        </h1>
      </Match>
      <Match when={p.block.type === "heading" && p.block.level === 2}>
        <h2 data-line={p.block.line}>
          <InlineContentRenderer content={headingBlock().content} />
        </h2>
      </Match>
      <Match when={p.block.type === "heading" && p.block.level === 3}>
        <h3 data-line={p.block.line}>
          <InlineContentRenderer content={headingBlock().content} />
        </h3>
      </Match>
      <Match when={p.block.type === "heading" && p.block.level === 4}>
        <h4 data-line={p.block.line}>
          <InlineContentRenderer content={headingBlock().content} />
        </h4>
      </Match>
      <Match when={p.block.type === "heading" && p.block.level === 5}>
        <h5 data-line={p.block.line}>
          <InlineContentRenderer content={headingBlock().content} />
        </h5>
      </Match>
      <Match when={p.block.type === "heading" && p.block.level === 6}>
        <h6 data-line={p.block.line}>
          <InlineContentRenderer content={headingBlock().content} />
        </h6>
      </Match>
      <Match when={p.block.type === "paragraph"}>
        <p data-line={p.block.line}>
          <InlineContentRenderer content={paragraphBlock().content} />
        </p>
      </Match>
      <Match when={p.block.type === "list"}>
        <ListRenderer
          list={listBlock()}
          images={p.images}
          renderImage={p.renderImage}
        />
      </Match>
      <Match when={p.block.type === "image"}>
        <ImageBlockRenderer
          src={imageBlock().src}
          alt={imageBlock().alt}
          width={imageBlock().width}
          height={imageBlock().height}
          line={imageBlock().line}
          images={p.images}
          renderImage={p.renderImage}
        />
      </Match>
      <Match when={p.block.type === "horizontal-rule"}>
        <hr data-line={p.block.line} />
      </Match>
      <Match when={p.block.type === "blockquote"}>
        <blockquote data-line={p.block.line}>
          <MarkdownBlocksRenderer
            blocks={blockquoteBlock().blocks}
            images={p.images}
            renderImage={p.renderImage}
          />
        </blockquote>
      </Match>
      <Match when={p.block.type === "table"}>
        <TableBlockRenderer block={tableBlock()} />
      </Match>
      <Match when={p.block.type === "code-block"}>
        <pre data-line={p.block.line}>
          <code>
            {(p.block as ParsedMarkdownBlock & { type: "code-block" }).code}
          </code>
        </pre>
      </Match>
    </Switch>
  );
}

type ImageBlockRendererProps = {
  src?: string;
  alt?: string;
  width?: number;
  height?: number;
  line?: number;
  images?: ImageMap;
  renderImage?: MarkdownImageRenderer;
};

function ImageBlockRenderer(p: ImageBlockRendererProps) {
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

type TableBlockRendererProps = {
  block: ParsedMarkdownBlock & { type: "table" };
};

function TableBlockRenderer(p: TableBlockRendererProps) {
  const cellStyle = (i: number) => {
    const align = p.block.align?.[i];
    return align ? { "text-align": align } : undefined;
  };
  return (
    <table data-line={p.block.line}>
      <Show when={p.block.header && p.block.header.length > 0}>
        <thead>
          <For each={p.block.header}>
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
      <Show when={p.block.rows && p.block.rows.length > 0}>
        <tbody>
          <For each={p.block.rows}>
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
