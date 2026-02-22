// ── Tool declarations (sent to Gemini so it knows what functions exist) ───────

// IMPORTANT NOTE embedded in every description:
// The user message always begins with "[CSV columns: col1, col2, ...]".
// Always copy column names character-for-character from that list.
// Never guess, abbreviate, or change capitalisation.

const COL_NOTE = 'Use the exact column name as it appears in the [CSV columns: ...] header at the top of the message — copy it character-for-character, preserving spaces and capitalisation.';

export const CSV_TOOL_DECLARATIONS = [
  {
    name: 'compute_column_stats',
    description:
      'Compute descriptive statistics (mean, median, std, min, max, count) for a numeric column. ' + COL_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        column: {
          type: 'STRING',
          description: 'Exact column name copied from [CSV columns: ...]. Example: if the header says "Favorite Count" pass "Favorite Count", not "favorite_count".',
        },
      },
      required: ['column'],
    },
  },
  {
    name: 'get_value_counts',
    description:
      'Count occurrences of each unique value in a column (for categorical data). ' + COL_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        column: {
          type: 'STRING',
          description: 'Exact column name copied from [CSV columns: ...]. ' + COL_NOTE,
        },
        top_n: { type: 'NUMBER', description: 'How many top values to return (default 10)' },
      },
      required: ['column'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot a numeric metric (views, likes, comments, etc.) vs time for channel videos or any tabular data with a date column. Use when the user asks to plot, chart, or graph any metric over time. ' +
      COL_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        metric_column: {
          type: 'STRING',
          description:
            'Exact numeric column name: viewCount, likeCount, commentCount, View Count, Favorite Count, etc. Copy from [CSV columns: ...] or use viewCount/likeCount/commentCount for YouTube videos.',
        },
        date_column: {
          type: 'STRING',
          description:
            'Exact date/time column. For YouTube videos use "releaseDate". For CSV use the date column name from the header. Default: releaseDate or first date-like column.',
        },
      },
      required: ['metric_column'],
    },
  },
  {
    name: 'play_video',
    description:
      'Play or open a YouTube video from the loaded channel data. Use when the user asks to play, open, or watch a video. ' +
      'Selection: by title (e.g. "asbestos" for a video with that word in the title), by ordinal (e.g. "first", "second", 1, 2), or "most_viewed" for the highest-view-count video.',
    parameters: {
      type: 'OBJECT',
      properties: {
        selector: {
          type: 'STRING',
          description:
            'How to select the video: "most_viewed", ordinal like "first"/"second"/1/2, or a partial title keyword (e.g. "asbestos" to find the asbestos video).',
        },
      },
      required: ['selector'],
    },
  },
  {
    name: 'compute_stats_json',
    description:
      'Compute mean, median, std, min, and max for a numeric field in YouTube channel JSON or any tabular data. Use when the user asks for statistics, average, or distribution of a numeric column. Supports viewCount, likeCount, commentCount, duration (parsed to seconds). ' +
      COL_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        column: {
          type: 'STRING',
          description:
            'Numeric field name: viewCount, likeCount, commentCount, duration, or any exact column from [CSV columns: ...]. For duration, values are parsed to seconds.',
        },
      },
      required: ['column'],
    },
  },
  {
    name: 'get_top_tweets',
    description:
      'Return the top or bottom N rows sorted by any metric. For tweets: returns text + metrics. For YouTube channel JSON: returns title + viewCount, likeCount, etc. ' +
      'Use when the user asks for the best/worst/most/least viewed, most liked, title of most viewed video, title of least viewed video, top N by any metric. ' +
      'Supports "engagement" (Favorite Count / View Count) for CSV, and viewCount/likeCount/commentCount for channel data. ' + COL_NOTE,
    parameters: {
      type: 'OBJECT',
      properties: {
        sort_column: {
          type: 'STRING',
          description: 'Metric to sort by. Use "engagement" for engagement ratio, or any exact column name from [CSV columns: ...].',
        },
        n: { type: 'NUMBER', description: 'Number of tweets to return (default 10).' },
        ascending: {
          type: 'BOOLEAN',
          description: 'false = highest first (top performers), true = lowest first (worst performers). Default false.',
        },
      },
      required: ['sort_column'],
    },
  },
];

// ── Parse a CSV line, respecting quoted fields ────────────────────────────────

const parseLine = (line) => {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

// ── Parse a full CSV text into an array of row objects ────────────────────────

export const parseCsvToRows = (text) => {
  const lines = text.split('\n').filter((l) => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = parseLine(lines[0]).map((h) => h.replace(/^"|"$/g, ''));
  const rows = lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = (vals[i] || '').replace(/^"|"$/g, '');
    });
    return obj;
  });
  return { headers, rows };
};

// ── Column lookup (case-insensitive + whitespace-tolerant) ───────────────────
// Gemini often passes column names in a slightly different case than the CSV header.
// This finds the actual header key so the lookup always works.

const resolveCol = (rows, name) => {
  if (!rows.length || !name) return name;
  const keys = Object.keys(rows[0]);
  // 1. exact match
  if (keys.includes(name)) return name;
  const norm = (s) => s.toLowerCase().replace(/[\s_-]+/g, '');
  const target = norm(name);
  // 2. normalised match
  return keys.find((k) => norm(k) === target) || name;
};

// ── Math helpers ──────────────────────────────────────────────────────────────

const numericValues = (rows, col) =>
  rows.map((r) => parseFloat(r[col])).filter((v) => !isNaN(v));

const median = (sorted) =>
  sorted.length % 2 === 0
    ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
    : sorted[Math.floor(sorted.length / 2)];

const fmt = (n) => +n.toFixed(4);

// Parse duration string to seconds. Supports "54m 46s", "1m 38s", "PT54M46S" (ISO 8601).
const parseDurationToSeconds = (val) => {
  if (val == null || val === '') return NaN;
  const s = String(val).trim();
  // ISO 8601: PT1H2M3S
  const iso = s.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (iso) {
    const h = parseInt(iso[1] || 0, 10);
    const m = parseInt(iso[2] || 0, 10);
    const sec = parseInt(iso[3] || 0, 10);
    return h * 3600 + m * 60 + sec;
  }
  // Human format: "54m 46s", "1m 38s"
  let total = 0;
  const hm = s.match(/(\d+)\s*h(?:ours?)?/i);
  const mm = s.match(/(\d+)\s*m(?:in(?:utes?)?)?/i);
  const sm = s.match(/(\d+)\s*s(?:ec(?:onds?)?)?/i);
  if (hm) total += parseInt(hm[1], 10) * 3600;
  if (mm) total += parseInt(mm[1], 10) * 60;
  if (sm) total += parseInt(sm[1], 10);
  return total || NaN;
};

// ── Build a slim CSV with only the key analytical columns ────────────────────
// Extracts text, language, type, engagement metrics, and the computed engagement
// ratio. Returns a plain CSV string Gemini can read directly in its context —
// no base64 or Python needed. ~6-10k tokens for a 250-row tweet dataset.

const SLIM_PATTERNS = [
  /^text$/i,
  /^language$/i,
  /^type$/i,
  /^view.?count$/i,
  /^reply.?count$/i,
  /^retweet.?count$/i,
  /^quote.?count$/i,
  /^favorite.?count$/i,
  /^like.?count$/i,
  /^comment.?count$/i,
  /^release.?date$/i,
  /^title$/i,
  /^(created.?at|timestamp|date)$/i,
  /^engagement$/i,            // computed column added by enrichWithEngagement
];

export const buildSlimCsv = (rows, headers) => {
  if (!rows.length || !headers.length) return '';

  // Pick columns that match any slim pattern, preserving header order
  const slimHeaders = headers.filter((h) => SLIM_PATTERNS.some((re) => re.test(h)));
  if (!slimHeaders.length) return '';

  const escapeCell = (v) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const lines = [
    slimHeaders.join(','),
    ...rows.map((r) => slimHeaders.map((h) => escapeCell(r[h])).join(',')),
  ];
  return lines.join('\n');
};

// ── Enrich rows with computed engagement column ───────────────────────────────
// Adds engagement = Favorite Count / View Count to every row.
// Returns { rows: enrichedRows, headers: updatedHeaders }.
// Safe to call even if the columns aren't present (skips gracefully).

export const enrichWithEngagement = (rows, headers) => {
  if (!rows.length) return { rows, headers };

  // Auto-detect favorite and view columns
  const favCol =
    headers.find((h) => /favorite.?count/i.test(h)) ||
    headers.find((h) => /^likes?$/i.test(h));
  const viewCol =
    headers.find((h) => /view.?count/i.test(h)) ||
    headers.find((h) => /^views?$/i.test(h));

  if (!favCol || !viewCol) return { rows, headers };
  if (headers.includes('engagement')) return { rows, headers }; // already added

  const enriched = rows.map((r) => {
    const fav  = parseFloat(r[favCol]);
    const view = parseFloat(r[viewCol]);
    const eng  = !isNaN(fav) && !isNaN(view) && view > 0
      ? +(fav / view).toFixed(6)
      : null;
    return { ...r, engagement: eng };
  });

  return { rows: enriched, headers: [...headers, 'engagement'] };
};

// ── Dataset summary (auto-computed when CSV is loaded) ───────────────────────
// Returns a compact markdown string describing every column so Gemini always
// has exact column names, types, and value distributions in its context.

export const computeDatasetSummary = (rows, headers) => {
  if (!rows.length || !headers.length) return '';

  const lines = [`**Dataset: ${rows.length} rows × ${headers.length} columns**\n`];
  const numericCols = [];
  const categoricalCols = [];

  headers.forEach((h) => {
    const vals = rows.map((r) => r[h]).filter((v) => v !== '' && v !== undefined && v !== null);
    const numVals = vals.map((v) => parseFloat(v)).filter((v) => !isNaN(v));
    const numericRatio = numVals.length / (vals.length || 1);

    if (numericRatio >= 0.8 && numVals.length > 0) {
      const mean = numVals.reduce((a, b) => a + b, 0) / numVals.length;
      numericCols.push({
        name: h,
        count: numVals.length,
        mean: +mean.toFixed(2),
        min: Math.min(...numVals),
        max: Math.max(...numVals),
      });
    } else {
      const counts = {};
      vals.forEach((v) => { counts[v] = (counts[v] || 0) + 1; });
      const top = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([v, n]) => `${v} (${n})`)
        .join(', ');
      categoricalCols.push({ name: h, unique: Object.keys(counts).length, top });
    }
  });

  if (numericCols.length) {
    lines.push('**Numeric columns** (exact names — use these verbatim in tool calls):');
    numericCols.forEach((c) => {
      lines.push(`  • "${c.name}": mean=${c.mean}, min=${c.min}, max=${c.max}, n=${c.count}`);
    });
  }

  if (categoricalCols.length) {
    lines.push('\n**Categorical columns** (exact names — use these verbatim in tool calls):');
    categoricalCols.forEach((c) => {
      lines.push(`  • "${c.name}": ${c.unique} unique values — top: ${c.top}`);
    });
  }

  return lines.join('\n');
};

// ── Client-side tool executor ─────────────────────────────────────────────────

export const executeTool = (toolName, args, rows) => {
  const availableHeaders = rows.length ? Object.keys(rows[0]) : [];
  console.group(`[CSV Tool] ${toolName}`);
  console.log('args:', args);
  console.log('rows loaded:', rows.length);
  console.log('available headers:', availableHeaders);
  console.groupEnd();

  switch (toolName) {
    case 'compute_column_stats': {
      const col = resolveCol(rows, args.column);
      console.log(`[compute_column_stats] resolved column: "${args.column}" → "${col}"`);
      const vals = numericValues(rows, col);
      if (!vals.length)
        return { error: `No numeric values found in column "${col}". Available columns: ${availableHeaders.join(', ')}` };
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sorted = [...vals].sort((a, b) => a - b);
      const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
      return {
        column: col,
        count: vals.length,
        mean: fmt(mean),
        median: fmt(median(sorted)),
        std: fmt(Math.sqrt(variance)),
        min: Math.min(...vals),
        max: Math.max(...vals),
      };
    }

    case 'compute_stats_json': {
      const col = resolveCol(rows, args.column);
      const isDuration = /duration/i.test(col);
      const vals = isDuration
        ? rows.map((r) => parseDurationToSeconds(r[col])).filter((v) => !isNaN(v) && v > 0)
        : numericValues(rows, col);
      if (!vals.length)
        return { error: `No numeric values found for "${col}". Available: ${availableHeaders.join(', ')}. For duration, use "duration" or "durationRaw".` };
      const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
      const sorted = [...vals].sort((a, b) => a - b);
      const variance = vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length;
      return {
        column: col,
        count: vals.length,
        mean: fmt(mean),
        median: fmt(median(sorted)),
        std: fmt(Math.sqrt(variance)),
        min: Math.min(...vals),
        max: Math.max(...vals),
        unit: isDuration ? 'seconds' : undefined,
      };
    }

    case 'get_value_counts': {
      const col = resolveCol(rows, args.column);
      console.log(`[get_value_counts] resolved column: "${args.column}" → "${col}"`);
      const topN = args.top_n || 10;
      const counts = {};
      rows.forEach((r) => {
        const v = r[col];
        if (v !== undefined && v !== '') counts[v] = (counts[v] || 0) + 1;
      });
      const sorted = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, topN);
      return {
        column: col,
        total_rows: rows.length,
        value_counts: Object.fromEntries(sorted),
      };
    }

    case 'plot_metric_vs_time': {
      const metricCol = resolveCol(rows, args.metric_column);
      const dateCol = args.date_column
        ? resolveCol(rows, args.date_column)
        : availableHeaders.find((h) =>
            /releaseDate|release.?date|created|timestamp|date/i.test(h)
          ) || availableHeaders[0];
      const vals = rows
        .map((r) => {
          const dateVal = r[dateCol];
          const numVal = parseFloat(r[metricCol]);
          if (!dateVal || isNaN(numVal)) return null;
          const d = new Date(dateVal);
          return isNaN(d.getTime())
            ? null
            : { dateLabel: dateVal, dateSort: d.getTime(), value: numVal };
        })
        .filter(Boolean);
      if (!vals.length)
        return {
          error: `No valid data for metric "${metricCol}" and date "${dateCol}". Available: ${availableHeaders.join(', ')}`,
        };
      vals.sort((a, b) => a.dateSort - b.dateSort);
      const data = vals.map(({ dateLabel, value }) => ({
        dateLabel: dateLabel.length > 20 ? dateLabel.slice(0, 20) + '…' : dateLabel,
        value,
      }));
      return {
        _chartType: 'metricVsTime',
        data,
        metricColumn: metricCol,
        dateColumn: dateCol,
      };
    }

    case 'play_video': {
      const sel = String(args.selector || '').trim().toLowerCase();
      if (!sel) return { error: 'play_video requires a selector (title keyword, ordinal like "first", or "most_viewed").' };

      // Need video rows with videoId, videoUrl, title. YouTube JSON and some CSVs have these.
      const videoIdCol = availableHeaders.find((h) => /^videoId$/i.test(h)) || availableHeaders.find((h) => /video.?id/i.test(h));
      const videoUrlCol = availableHeaders.find((h) => /^videoUrl$/i.test(h)) || availableHeaders.find((h) => /video.?url|url/i.test(h));
      const titleCol = availableHeaders.find((h) => /^title$/i.test(h)) || availableHeaders.find((h) => /title|name/i.test(h));
      const viewCol = availableHeaders.find((h) => /^viewCount$/i.test(h)) || availableHeaders.find((h) => /view.?count/i.test(h));

      let video = null;

      if (sel === 'most_viewed' || sel === 'most viewed') {
        if (!viewCol) return { error: 'No view count column found. Cannot select "most viewed" video.' };
        const sorted = [...rows].sort((a, b) => {
          const av = parseFloat(a[viewCol]) || 0;
          const bv = parseFloat(b[viewCol]) || 0;
          return bv - av;
        });
        video = sorted[0];
      } else if (/^(first|1st|1)$/i.test(sel)) {
        video = rows[0];
      } else if (/^(second|2nd|2)$/i.test(sel)) {
        video = rows[1];
      } else if (/^(third|3rd|3)$/i.test(sel)) {
        video = rows[2];
      } else if (/^(\d+)$/.test(sel)) {
        const idx = parseInt(sel, 10) - 1;
        video = rows[idx];
      } else {
        // Partial title match: try full phrase first, then any significant word (handles "asbestos video" → match "asbestos")
        const titleCol2 = titleCol || availableHeaders[0];
        const words = sel.split(/\s+/).filter((w) => w.length > 2);
        video = rows.find((r) => {
          const t = String(r[titleCol2] || '').toLowerCase();
          if (t.includes(sel)) return true;
          return words.some((word) => t.includes(word));
        });
      }

      if (!video) {
        const hint = sel === 'most_viewed' || sel === 'most viewed'
          ? 'No view count column or no rows.'
          : `No video matching "${args.selector}". Try "most_viewed", "first", or a title keyword.`;
        return { error: hint };
      }

      const vid = video[videoIdCol] || video.videoId;
      const url = video[videoUrlCol] || video.videoUrl || (vid ? `https://www.youtube.com/watch?v=${vid}` : null);
      const title = video[titleCol] || video.title || 'Video';

      if (!url) return { error: 'Could not determine video URL. Make sure the data has videoId or videoUrl.' };

      return {
        _chartType: 'playVideo',
        videoUrl: url,
        title,
        thumbnailUrl: vid ? `https://img.youtube.com/vi/${vid}/hqdefault.jpg` : null,
      };
    }

    case 'get_top_tweets': {
      const sortCol = resolveCol(rows, args.sort_column) || args.sort_column;
      console.log(`[get_top_tweets] sort="${sortCol}" n=${args.n} asc=${args.ascending}`);
      const n   = args.n || 10;
      const asc = args.ascending ?? false;

      // Detect text/title column for display (tweets use "text", YouTube uses "title")
      const textCol =
        availableHeaders.find((h) => /^text$/i.test(h)) ||
        availableHeaders.find((h) => /^title$/i.test(h)) ||
        availableHeaders.find((h) => /text|content|tweet|body|title/i.test(h));

      // Detect key metric columns
      const favCol  = availableHeaders.find((h) => /favorite.?count/i.test(h));
      const viewCol = availableHeaders.find((h) => /view.?count/i.test(h));
      const engCol  = availableHeaders.includes('engagement') ? 'engagement' : null;

      const sorted = [...rows].sort((a, b) => {
        const av = parseFloat(a[sortCol]);
        const bv = parseFloat(b[sortCol]);
        if (!isNaN(av) && !isNaN(bv)) return asc ? av - bv : bv - av;
        return 0;
      });

      const topRows = sorted.slice(0, n).map((r, i) => {
        const out = { rank: i + 1 };
        if (textCol) out[textCol === 'title' ? 'title' : 'text'] = String(r[textCol] || '').slice(0, 200);
        if (favCol)  out[favCol]  = r[favCol];
        if (viewCol) out[viewCol] = r[viewCol];
        if (engCol)  out.engagement = r.engagement;
        return out;
      });

      if (!topRows.length)
        return { error: `No rows found. Column "${sortCol}" may not exist. Available: ${availableHeaders.join(', ')}` };

      return {
        sort_column: sortCol,
        direction: asc ? 'ascending (lowest first)' : 'descending (highest first)',
        count: topRows.length,
        tweets: topRows,
      };
    }

    default:
      return { error: `Unknown tool: ${toolName}` };
  }
};
