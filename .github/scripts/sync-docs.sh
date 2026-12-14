#!/bin/bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$REPO_DIR"

ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY:?ANTHROPIC_API_KEY is required}"

# ---------------------------------------------------------------------------
# 1. Detect what changed
# ---------------------------------------------------------------------------

# Manual runs (workflow_dispatch) can override the diff base and skip the
# deploy-commit gate: used to recover a release the automatic run missed.
DIFF_BASE_OVERRIDE="${DIFF_BASE_OVERRIDE:-}"
if [ -n "$DIFF_BASE_OVERRIDE" ]; then
    if ! git cat-file -e "$DIFF_BASE_OVERRIDE" 2>/dev/null; then
        echo "DIFF_BASE_OVERRIDE '$DIFF_BASE_OVERRIDE' not found in history."
        exit 1
    fi
    DIFF_BASE="$DIFF_BASE_OVERRIDE"
    echo "Manual run, diffing against override: $DIFF_BASE"
else
if [ -n "${DIFF_HEAD_OVERRIDE:-}" ]; then
    echo "DIFF_HEAD_OVERRIDE needs DIFF_BASE_OVERRIDE."
    exit 1
fi

# Catch-up run (the schedule, or "Run workflow" without inputs): cover every
# release deployed since the last successful sync. The docs describe released
# versions, so the range ends at the newest deploy commit, not at HEAD.
LATEST_DEPLOY="$(git log --grep '^Deploy version' --format=%H -n 1)"
if [ -z "$LATEST_DEPLOY" ]; then
    echo "No deploy commit found. Skipping."
    exit 0
fi

# LAST_SYNC_SHA is where the last successful run stopped (the workflow looks
# it up). Rounding it down to a deploy commit gives the base: exact after a
# catch-up, a small overlap after a range run that ended between deploys.
LAST_SYNC_SHA="${LAST_SYNC_SHA:-}"
SYNCED_DEPLOY=""
if [ -n "$LAST_SYNC_SHA" ] && git cat-file -e "$LAST_SYNC_SHA" 2>/dev/null; then
    SYNCED_DEPLOY="$(git log --grep '^Deploy version' --format=%H -n 1 "$LAST_SYNC_SHA")"
fi

if [ -n "$SYNCED_DEPLOY" ]; then
    if [ "$SYNCED_DEPLOY" = "$LATEST_DEPLOY" ]; then
        echo "Nothing deployed since the last sync ($SYNCED_DEPLOY). Skipping."
        exit 0
    fi
    DIFF_BASE="$SYNCED_DEPLOY"
    echo "Catching up from the last synced deploy: $SYNCED_DEPLOY"
else
    # No usable record of a past sync: cover the latest release only.
    DIFF_BASE="$(git log --grep '^Deploy version' --format=%H --skip 1 -n 1)"
    if [ -z "$DIFF_BASE" ]; then
        echo "No previous deploy to diff against. Skipping."
        exit 0
    fi
    echo "::warning::No previous successful sync found; covering only the latest release (from $DIFF_BASE)."
fi
DIFF_HEAD_DEFAULT="$LATEST_DEPLOY"
echo "Releases covered:"
git log --grep '^Deploy version' --format='  %s' "$DIFF_BASE".."$LATEST_DEPLOY"

fi  # end DIFF_BASE_OVERRIDE

DIFF_HEAD="${DIFF_HEAD_OVERRIDE:-${DIFF_HEAD_DEFAULT:-HEAD}}"
if ! git cat-file -e "$DIFF_HEAD" 2>/dev/null; then
    echo "DIFF_HEAD_OVERRIDE '$DIFF_HEAD' not found in history."
    exit 1
fi

# Filter to doc-relevant paths: exclude clearly-internal infrastructure that
# cannot affect admin/user docs (DB layer, middleware, task scheduling). Keeps
# client/src, server/routes, server/worker_routines, server/dhis2, lib/*: all of
# which can carry user-facing or admin behaviour. The chunker (below) guarantees
# correctness even when the filter keeps more than strictly needed.
git diff "$DIFF_BASE".."$DIFF_HEAD" -- \
    'server/**/*.ts' 'client/src/**/*.tsx' 'client/src/**/*.ts' 'lib/**/*.ts' \
    ':!deno.lock' ':!lib/translate/ui_strings.ts' \
    ':!server/db/**' ':!server/middleware/**' ':!server/task_management/**' \
    > /tmp/sync_docs_diff.txt 2>/dev/null || true

# Refuse a diff over 1.8MB (6 chunks, under MAX_CHUNKS below) rather than truncate
# it: a truncated diff silently drops most of the release. Split a large range
# into manual runs with diff_base and diff_head instead.
if [ "$(wc -c < /tmp/sync_docs_diff.txt)" -gt 1800000 ]; then
    # Fails rather than skips: a successful run moves the next catch-up past
    # this range, so a skip would drop these releases from the docs for good.
    echo "::error::Diff $DIFF_BASE..$DIFF_HEAD is $(wc -c < /tmp/sync_docs_diff.txt) bytes, over the 1.8MB limit. Run the workflow manually with diff_base/diff_head ranges that split it, in order; the next catch-up continues from the last range's diff_head."
    exit 1
fi

if [ "$(wc -c < /tmp/sync_docs_diff.txt)" -eq 0 ]; then
    echo "No source file changes. Skipping."
    exit 0
fi

echo "Diff: $(wc -c < /tmp/sync_docs_diff.txt) bytes"

# ---------------------------------------------------------------------------
# 2-4. Read doc pages, review the diff in chunks, apply updates
# ---------------------------------------------------------------------------
#
# A release diff can be larger than fits (with all doc pages) in one model
# context window. We split the diff at file boundaries into chunks and review
# each chunk in its own API call, carrying the (cumulatively refined) doc pages
# from one chunk to the next so no chunk's rewrite clobbers another's.

python3 << 'PYEOF'
import json, glob, os, sys, re, urllib.request, urllib.error

CHUNK_BYTES = 300000   # diff bytes per call; + ~200KB of pages stays within 200K-token context
MAX_CHUNKS = 10         # guardrail against runaway diffs
ALLOWED_PREFIXES = ('admin-guide/', 'user-guide/', 'fr/admin-guide/', 'fr/user-guide/')

doc_dir = '_site_repo/src/content/docs'

# --- Load doc pages ---
pages = {}
for section in ['admin-guide', 'user-guide', 'fr/admin-guide', 'fr/user-guide']:
    for filepath in sorted(glob.glob(os.path.join(doc_dir, section, '*.md'))):
        rel_path = os.path.relpath(filepath, doc_dir)
        pages[rel_path] = open(filepath, 'r', encoding='utf-8').read()
originals = dict(pages)
print(f"Loaded {len(pages)} doc pages")

# --- Split the diff into file-boundary chunks ---
diff = open('/tmp/sync_docs_diff.txt', 'r', errors='replace').read()
file_diffs = re.split(r'(?m)(?=^diff --git )', diff)
file_diffs = [fd for fd in file_diffs if fd.strip()]

chunks = []
current = ''
for fd in file_diffs:
    if current and len(current) + len(fd) > CHUNK_BYTES:
        chunks.append(current)
        current = fd
    else:
        current += fd
if current:
    chunks.append(current)
if not chunks:
    chunks = ['']

if len(chunks) > MAX_CHUNKS:
    print(f"ERROR: diff needs {len(chunks)} chunks (> MAX_CHUNKS={MAX_CHUNKS}). Aborting.")
    sys.exit(1)
print(f"Diff split into {len(chunks)} chunk(s)")


def build_prompt(diff_text, pages_dict):
    return (
        "You are reviewing platform source code changes to determine whether the FASTR Analytics "
        "documentation site needs updating.\n\n"
        "This may be one part of a larger release diff. Only act on what this diff shows; leave "
        "pages unrelated to it unchanged.\n\n"
        "Platform diff:\n```diff\n" + diff_text + "\n```\n\n"
        "Current documentation pages (JSON, keys are paths relative to src/content/docs/, "
        "values are full markdown content):\n"
        + json.dumps(pages_dict, ensure_ascii=False) + "\n\n"
        "Documentation conventions:\n"
        "- Audiences: Administrators (admin-guide) and Analysts/Editors/Viewers (user-guide)\n"
        "- Prose-first: every section opens with explanatory prose; bullet lists only enumerate specific items\n"
        "- Terminology (use exactly): Instance | Product | Folder | Scope | Admin area | "
        "Facility | Module | Results package | Slide deck | Report | Figure\n"
        "- Voice: direct, present tense, second person (\"Click Save\", not \"You will click\")\n"
        "- Bold UI element names: **Save**, **Create**, **Delete**\n"
        "- Screenshot placeholders look like: :::caution[Screenshot needed]\\nDescription\\n:::\n"
        "- Actual screenshots look like: ![Alt text](/images/filename.png)\n"
        "- Do NOT modify methodology/, overview/, or resources/ pages\n"
        "- English pages are the source; fr/ pages mirror them in French\n"
        "- Keep sentences simple to aid translation\n"
        "- Preserve existing frontmatter (title, description, sidebar.order) unless the title must change\n"
        "- Do not add, remove, or modify screenshot placeholders or image references: leave them exactly as-is\n\n"
        "Task:\n"
        "1. Determine which admin-guide and user-guide pages need TEXT updates based on the platform changes.\n"
        "   Only include a page here if its prose wording genuinely needs to change.\n"
        "2. For each page needing text updates, return the complete updated markdown content.\n"
        "3. Update both the English page AND its fr/ mirror (translate the changed text to French).\n\n"
        "Return strict JSON only, no preamble, no markdown wrapper:\n"
        "{\n"
        "  \"updates_needed\": true,\n"
        "  \"pages\": [\n"
        "    {\n"
        "      \"path\": \"admin-guide/modules.md\",\n"
        "      \"updated_content\": \"---\\ntitle: ...\\n---\\n...\",\n"
        "      \"reason\": \"one sentence explaining what text changed\"\n"
        "    }\n"
        "  ]\n"
        "}\n\n"
        "If no text updates needed: \"pages\": []"
    )


def call_api(prompt):
    """Stream one request; return parsed JSON. Exits non-zero on truncation or parse failure."""
    body = {
        'model': 'claude-sonnet-4-6',
        'max_tokens': 64000,
        'stream': True,
        'system': 'You output only valid JSON. No preamble, no explanation, no markdown code fences.',
        'messages': [{'role': 'user', 'content': prompt}],
    }
    req = urllib.request.Request(
        'https://api.anthropic.com/v1/messages',
        data=json.dumps(body).encode('utf-8'),
        headers={
            'x-api-key': os.environ['ANTHROPIC_API_KEY'],
            'anthropic-version': '2023-06-01',
            'content-type': 'application/json',
        },
    )
    # A stream that drops mid-response (no stop_reason), a stream error event
    # such as overloaded, or a 429/5xx is transient: retry the chunk rather
    # than lose the whole run. Any other HTTP error is fatal.
    import time, http.client
    ATTEMPTS = 3
    for attempt in range(1, ATTEMPTS + 1):
        text_parts, stop_reason, failure = [], None, None
        try:
            with urllib.request.urlopen(req, timeout=1800) as resp:
                for raw_line in resp:
                    line = raw_line.decode('utf-8').strip()
                    if not line.startswith('data: '):
                        continue
                    event = json.loads(line[len('data: '):])
                    etype = event.get('type')
                    if etype == 'content_block_delta':
                        delta = event.get('delta', {})
                        if delta.get('type') == 'text_delta':
                            text_parts.append(delta['text'])
                    elif etype == 'message_delta':
                        stop_reason = event.get('delta', {}).get('stop_reason')
                    elif etype == 'error':
                        failure = f"stream error: {event}"
                        break
        except urllib.error.HTTPError as e:
            detail = f"{e.code} {e.read().decode('utf-8', errors='replace')[:1000]}"
            if e.code != 429 and e.code < 500:
                print(f"API request failed: {detail}")
                sys.exit(1)
            failure = f"HTTP {detail}"
        except (urllib.error.URLError, http.client.HTTPException, OSError) as e:
            failure = f"connection error: {e}"
        if failure is None and stop_reason is None:
            failure = "stream ended without a stop_reason"
        if failure is None:
            break
        print(f"  Attempt {attempt}/{ATTEMPTS} failed: {failure}")
        if attempt == ATTEMPTS:
            print("ERROR: API call failed on every attempt.")
            sys.exit(1)
        time.sleep(30 * attempt)

    text = ''.join(text_parts).strip()
    print(f"  Response: {len(text)} chars, stop_reason={stop_reason}")
    if stop_reason == 'max_tokens':
        print("ERROR: response truncated at max_tokens, doc updates would be lost. Failing loudly.")
        sys.exit(1)
    start = text.find('{')
    if start == -1:
        print(f"ERROR: no JSON object found in response. Raw text:\n{text[:500]}")
        sys.exit(1)
    try:
        result, _ = json.JSONDecoder().raw_decode(text, start)
    except json.JSONDecodeError as e:
        print(f"ERROR: JSON parse error: {e}\nRaw text:\n{text[:500]}")
        sys.exit(1)
    return result


# --- Review each chunk, refining pages cumulatively ---
for i, chunk in enumerate(chunks, 1):
    print(f"Chunk {i}/{len(chunks)} ({len(chunk)} bytes)")
    result = call_api(build_prompt(chunk, pages))

    for page in result.get('pages', []):
        path = page.get('path', '')
        if not (path.startswith(ALLOWED_PREFIXES) and path.endswith('.md')):
            print(f"  WARNING: ignoring out-of-scope path from model: {path!r}")
            continue
        pages[path] = page['updated_content']
        print(f"  Updated text: {path}")

# --- Write changed pages to disk ---
changed = [p for p in pages if pages[p] != originals.get(p)]
for path in changed:
    full_path = os.path.join(doc_dir, path)
    os.makedirs(os.path.dirname(full_path), exist_ok=True)
    open(full_path, 'w', encoding='utf-8').write(pages[path])
    print(f"Wrote: {path}")

if changed:
    print(f"Pages changed: {changed}")
else:
    print("No documentation updates needed.")
PYEOF

# ---------------------------------------------------------------------------
# 5. Commit and push to site repo
# ---------------------------------------------------------------------------

(
    cd _site_repo
    git config user.name  "github-actions[bot]"
    git config user.email "github-actions[bot]@users.noreply.github.com"
    git add src/content/docs/

    if git diff --cached --quiet; then
        echo "No changes to documentation: nothing to commit."
    else
        git commit -m "docs: sync documentation with platform changes"
        # Rebase over any commits that landed since checkout before pushing
        # (avoids non-fast-forward failures), mirroring generate-changelog.sh.
        git pull --rebase origin main
        git push origin main
        echo "Site repo updated."
    fi
)
