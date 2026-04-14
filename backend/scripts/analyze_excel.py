"""
analyze_excel.py
----------------
Reads an Excel file (first sheet only) and prints a JSON profiling report
to stdout.

Usage:
    python3 analyze_excel.py <path_to_excel_file>

Output (stdout, single-line JSON):
    {
        # --- scalar fields (stored as individual DB columns) ---
        "row_count":        <int>,
        "column_count":     <int>,
        "null_cells":       <int>,
        "numeric_columns":  <int>,
        "summary_text":     "<string>",

        # --- rich profiling (stored as profile_json in DB) ---
        "duplicate_rows":   <int>,
        "empty_columns":    <int>,
        "columns_info":     [ { column_name, inferred_type, null_count,
                                null_percentage, unique_values } ],
        "numeric_stats":    { "<col>": { min, max, mean, median } },
        "categorical_stats":{ "<col>": { unique_values, top_values } },
        "insights":         [ { type, message, columns } ]
    }

Exit codes:
    0 - success
    1 - error (details written to stderr)
"""

import sys
import json
import math
import pandas as pd


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def infer_type(series: pd.Series) -> str:
    """Map a pandas dtype to a human-readable type label."""
    if pd.api.types.is_bool_dtype(series):
        return "boolean"
    if pd.api.types.is_numeric_dtype(series):
        return "numeric"
    if pd.api.types.is_datetime64_any_dtype(series):
        return "datetime"
    return "text"


def safe_float(val) -> float | None:
    """Convert a value to float, returning None for NaN or Inf."""
    if val is None:
        return None
    try:
        f = float(val)
        return None if (math.isnan(f) or math.isinf(f)) else round(f, 4)
    except (TypeError, ValueError):
        return None


def top_values(series: pd.Series, n: int = 3) -> list:
    """Return the top-n most frequent non-null values as {value, count}."""
    vc = series.value_counts(dropna=True).head(n)
    return [{"value": str(v), "count": int(c)} for v, c in vc.items()]


def _col_list(names: list[str], cap: int = 5) -> str:
    """
    Format a list of column names for human-readable output.
    Caps the list at `cap` items and appends a count suffix for the rest.

    Examples:
        ["A", "B"]            → "A, B"
        ["A", "B", "C", "D",
         "E", "F", "G"]       → "A, B, C, D, E e mais 2"
    """
    if len(names) <= cap:
        return ", ".join(names)
    shown = ", ".join(names[:cap])
    remaining = len(names) - cap
    return f"{shown} e mais {remaining}"


# ---------------------------------------------------------------------------
# Insight engine
# ---------------------------------------------------------------------------

# Thresholds — kept as named constants so they are easy to adjust.
_NULL_CRITICAL        = 50.0  # % null → critical alert
_NULL_WARNING         = 30.0  # % null → moderate warning
_LOW_CARD_ABS         = 10    # ≤ N distinct values → concentrated categorical
_LOW_CARD_RATIO       = 0.05  # < 5 % of rows are distinct → concentrated categorical
_MIN_ROWS_CARD        = 20    # only apply full cardinality rules with enough rows
_LOW_CARD_SMALL_ABS   = 3     # ≤ N distinct values in a small dataset
_LOW_CARD_SMALL_RATIO = 0.50  # AND ≤ 50 % of rows are distinct (avoids noise)

# Keywords that suggest a numeric column is an identifier/key rather than a
# continuous measure.  Matched case-insensitively as substrings of the column
# name (e.g. "customer_id", "OrderCode", "InvoiceNum" all match).
_ID_KEYWORDS = frozenset({"id", "code", "key", "number", "num", "date"})


def _is_likely_identifier(col_name: str, inferred_type: str) -> bool:
    """
    Return True when a 100%-unique column should be reported as a possible
    identifier.

    Rules:
      - text or datetime columns → always flag (strings and dates are natural keys)
      - numeric columns → only flag when the column name contains an id-like
        keyword (e.g. "customer_id", "invoice_number").  Pure financial names
        such as BudgetUSD, ForecastUSD, ActualUSD are not flagged even though
        every value is unique.
    """
    if inferred_type in ("text", "datetime"):
        return True
    if inferred_type == "numeric":
        lower = col_name.lower()
        return any(kw in lower for kw in _ID_KEYWORDS)
    return False


# ---------------------------------------------------------------------------
# Recommendations — one static list per insight type
# ---------------------------------------------------------------------------

_RECOMMENDATIONS = {
    "high_nulls_critical": [
        "Investigue a origem dos valores ausentes antes de qualquer tratamento.",
        "Considere remover a coluna se o percentual de nulos for estrutural.",
        "Se manter, avalie imputação: média/mediana para numérico, moda para categórico.",
    ],
    "high_nulls_warning": [
        "Verifique se os nulos são aceitáveis para o contexto de análise.",
        "Considere imputação ou remoção das linhas com valores ausentes.",
    ],
    "identifier": [
        "Use esta coluna como chave primária ou índice de junção com outras tabelas.",
        "Evite incluir como feature em modelos preditivos.",
    ],
    "low_cardinality": [
        "Candidata a variável categórica — considere encoding (one-hot ou label encoding).",
        "Avalie agrupamento se houver categorias com baixa frequência.",
    ],
    "low_cardinality_caution": [
        "Colete mais dados para confirmar se a concentração de valores é real.",
        "Com volume maior, aplique a regra de baixa cardinalidade padrão.",
    ],
    "small_dataset": [
        "Evite conclusões estatísticas com menos de 20 linhas.",
        "Correlações e padrões de cardinalidade podem não ser representativos.",
    ],
    "empty_column": [
        "Remova a coluna — ela não carrega nenhuma informação.",
        "Verifique se os dados foram carregados corretamente para este campo.",
    ],
    "duplicate_rows": [
        "Remova as linhas duplicadas antes de qualquer análise agregada.",
        "Investigue se a duplicação é intencional (ex: histórico) ou erro de carga.",
    ],
}


# ---------------------------------------------------------------------------
# Dataset classification — keyword heuristic on column names
# ---------------------------------------------------------------------------

# Each entry: (label, [keywords]).  Matched case-insensitively as substrings.
_DATASET_CLASSIFIERS = [
    ("financial", [
        "budget", "revenue", "cost", "expense", "profit", "forecast",
        "actual", "variance", "amount", "price", "usd", "eur", "brl",
        "fiscal", "margin", "ebitda",
    ]),
    ("sales", [
        "sale", "order", "product", "sku", "quantity", "discount",
        "invoice", "deal", "opportunity", "pipeline", "lead", "quote",
    ]),
    ("customer", [
        "customer", "client", "email", "phone", "address", "city",
        "country", "segment", "churn", "lifetime", "contact", "crm",
    ]),
    ("hr", [
        "employee", "staff", "salary", "department", "hire", "position",
        "headcount", "workforce", "payroll", "leave", "performance",
    ]),
    ("logistics", [
        "shipment", "delivery", "warehouse", "inventory", "stock",
        "carrier", "freight", "tracking", "supplier", "dispatch",
    ]),
]


def _classify_dataset(column_names: list) -> dict:
    """
    Return a classification dict: { label, confidence, matched_keywords }.

    Confidence levels:
        high   — ≥ 3 keyword matches
        medium — 2 matches
        low    — 1 match or no match (label: "generic")
    """
    lower_cols   = [n.lower() for n in column_names]
    best_label   = "generic"
    best_score   = 0
    best_matches = []

    for label, keywords in _DATASET_CLASSIFIERS:
        matches = [kw for kw in keywords if any(kw in col for col in lower_cols)]
        if len(matches) > best_score:
            best_score   = len(matches)
            best_label   = label
            best_matches = matches

    if best_score == 0:
        return {"label": "generic", "confidence": "low", "matched_keywords": []}

    confidence = "high" if best_score >= 3 else "medium" if best_score >= 2 else "low"
    return {
        "label":            best_label,
        "confidence":       confidence,
        "matched_keywords": best_matches,
    }


# ---------------------------------------------------------------------------
# Data quality score (0 – 100)
# ---------------------------------------------------------------------------

def _compute_quality_score(
    row_count: int,
    column_count: int,
    null_cells: int,
    duplicate_rows: int,
    empty_columns: int,
    insights: list,
) -> int:
    """
    Compute a 0-100 quality score.  Higher is better.

    Penalties (all capped to avoid any single factor dominating):
      - Null ratio     → up to -40 pts  (null_cells / total_cells * 200)
      - Duplicate rows → up to -20 pts  (dup_rows / row_count * 100)
      - Empty columns  → up to -20 pts  (empty_cols / col_count * 100)
      - Critical-null columns → -5 pts each, up to -20 pts
    """
    score = 100.0

    total_cells = row_count * column_count
    if total_cells > 0:
        score -= min(null_cells / total_cells * 200, 40)

    if row_count > 0:
        score -= min(duplicate_rows / row_count * 100, 20)

    if column_count > 0:
        score -= min(empty_columns / column_count * 100, 20)

    critical_cols = sum(
        len(i["columns"]) for i in insights if i["type"] == "high_nulls_critical"
    )
    score -= min(critical_cols * 5, 20)

    return max(0, min(100, round(score)))


def _build_insights(columns_info: list, row_count: int, duplicate_rows: int = 0) -> list:
    """
    Apply heuristic rules over columns_info and return a list of insight dicts:

        {
            "type":            str,
            "columns":         [str],
            "message":         str,
            "recommendations": [str],   ← NEW: actionable suggestions per type
        }

    Insight types (in emission order):
        "small_dataset"           — row_count below the statistical threshold
        "duplicate_rows"          — one or more duplicate rows found
        "empty_column"            — column is 100 % null
        "identifier"              — column has 100 % unique non-null values
        "low_cardinality"         — very few distinct values (large dataset)
        "low_cardinality_caution" — possible concentration in a small dataset
        "high_nulls_critical"     — > 50 % null (non-empty columns only)
        "high_nulls_warning"      — > 30 % and ≤ 50 % null
    """
    is_small = 0 < row_count < _MIN_ROWS_CARD

    # Completely empty columns get their own insight and are excluded from all
    # other checks to avoid double-reporting them as high_nulls_critical.
    empty_col_names = [
        col["column_name"] for col in columns_info
        if row_count > 0 and col["null_percentage"] >= 100.0
    ]
    empty_col_set = set(empty_col_names)

    identifiers      = []
    low_card         = []
    low_card_caution = []
    nulls_critical   = []
    nulls_warning    = []

    for col in columns_info:
        name     = col["column_name"]
        unique   = col["unique_values"]
        null_pct = col["null_percentage"]

        # Already covered by empty_column insight
        if name in empty_col_set:
            continue

        # --- 100 % unique values → possible identifier ---
        # Guard: row_count > 1 so single-row datasets don't trigger this.
        # The cardinality check is always skipped for 100%-unique columns
        # regardless of whether they are flagged as identifiers, because
        # low-cardinality rules make no sense when every value is distinct.
        if row_count > 1 and unique == row_count:
            if _is_likely_identifier(name, col["inferred_type"]):
                identifiers.append(name)
            continue  # skip cardinality check — already identified or clearly continuous

        # --- Cardinality ---
        if not is_small and row_count >= _MIN_ROWS_CARD and unique >= 2:
            # Standard rules (two independent signals):
            #   a) absolute: ≤ _LOW_CARD_ABS distinct values
            #   b) relative: < _LOW_CARD_RATIO of rows are distinct
            ratio = unique / row_count
            if unique <= _LOW_CARD_ABS or ratio < _LOW_CARD_RATIO:
                low_card.append(name)

        elif is_small and unique >= 2:
            # Conservative rules for small datasets — both must hold:
            #   a) ≤ _LOW_CARD_SMALL_ABS distinct values
            #   b) ≤ _LOW_CARD_SMALL_RATIO of rows are distinct
            ratio = unique / row_count
            if unique <= _LOW_CARD_SMALL_ABS and ratio <= _LOW_CARD_SMALL_RATIO:
                low_card_caution.append(name)

        # --- High nulls ---
        if null_pct > _NULL_CRITICAL:
            nulls_critical.append(name)
        elif null_pct > _NULL_WARNING:
            nulls_warning.append(name)

    # ------------------------------------------------------------------
    # Helper: build a structured insight dict with recommendations
    # ------------------------------------------------------------------
    def _make(type_: str, columns: list, message: str) -> dict:
        return {
            "type":            type_,
            "columns":         columns,
            "message":         message,
            "recommendations": _RECOMMENDATIONS.get(type_, []),
        }

    # small_dataset is always first so users see the caveat before other insights
    insights = []

    if is_small:
        insights.append(_make(
            "small_dataset", [],
            f"Dataset pequeno ({row_count} linhas): alguns insights avançados "
            f"podem não aparecer por falta de volume suficiente.",
        ))

    if duplicate_rows > 0:
        insights.append(_make(
            "duplicate_rows", [],
            f"{duplicate_rows} linha(s) duplicada(s) detectada(s).",
        ))

    if empty_col_names:
        insights.append(_make(
            "empty_column", empty_col_names,
            f"Colunas completamente vazias (100% nulos): {_col_list(empty_col_names)}.",
        ))

    if identifiers:
        insights.append(_make(
            "identifier", identifiers,
            f"Possíveis identificadores (100% de valores únicos): {_col_list(identifiers)}.",
        ))

    if low_card:
        insights.append(_make(
            "low_cardinality", low_card,
            f"Colunas com baixa cardinalidade (valores concentrados): {_col_list(low_card)}.",
        ))

    if low_card_caution:
        insights.append(_make(
            "low_cardinality_caution", low_card_caution,
            f"Possível concentração de valores observada em amostra pequena: "
            f"{_col_list(low_card_caution)}.",
        ))

    if nulls_critical:
        insights.append(_make(
            "high_nulls_critical", nulls_critical,
            f"Colunas com mais de {int(_NULL_CRITICAL)}% de valores nulos: "
            f"{_col_list(nulls_critical)}.",
        ))

    if nulls_warning:
        insights.append(_make(
            "high_nulls_warning", nulls_warning,
            f"Colunas com mais de {int(_NULL_WARNING)}% de valores nulos: "
            f"{_col_list(nulls_warning)}.",
        ))

    return insights


# ---------------------------------------------------------------------------
# Core analysis
# ---------------------------------------------------------------------------

def analyze(file_path: str) -> dict:
    df = pd.read_excel(file_path, sheet_name=0)

    row_count      = len(df)
    column_count   = len(df.columns)
    null_cells     = int(df.isnull().sum().sum())
    duplicate_rows = int(df.duplicated().sum())
    empty_columns  = int(df.isnull().all(axis=0).sum())

    # Separate numeric vs categorical columns
    # Exclude bool from numeric so booleans land in categorical stats
    numeric_cols = [
        c for c in df.columns
        if pd.api.types.is_numeric_dtype(df[c])
        and not pd.api.types.is_bool_dtype(df[c])
    ]
    cat_cols = [
        c for c in df.columns
        if df[c].dtype == object
        or pd.api.types.is_bool_dtype(df[c])
    ]

    # ------------------------------------------------------------------
    # columns_info — one entry per column
    # ------------------------------------------------------------------
    columns_info = []
    for col in df.columns:
        null_count = int(df[col].isnull().sum())
        null_pct   = round(null_count / row_count * 100, 2) if row_count > 0 else 0.0
        unique     = int(df[col].nunique(dropna=True))
        columns_info.append({
            "column_name":     str(col),
            "inferred_type":   infer_type(df[col]),
            "null_count":      null_count,
            "null_percentage": null_pct,
            "unique_values":   unique,
        })

    # ------------------------------------------------------------------
    # numeric_stats — min / max / mean / median per numeric column
    # ------------------------------------------------------------------
    numeric_stats = {}
    for col in numeric_cols:
        s = df[col].dropna()
        numeric_stats[str(col)] = {
            "min":    safe_float(s.min()),
            "max":    safe_float(s.max()),
            "mean":   safe_float(s.mean()),
            "median": safe_float(s.median()),
        }

    # ------------------------------------------------------------------
    # categorical_stats — unique count + top 3 values per text/bool column
    # ------------------------------------------------------------------
    categorical_stats = {}
    for col in cat_cols:
        categorical_stats[str(col)] = {
            "unique_values": int(df[col].nunique(dropna=True)),
            "top_values":    top_values(df[col]),
        }

    # ------------------------------------------------------------------
    # Insights (heuristic rules)
    # ------------------------------------------------------------------
    insights = _build_insights(columns_info, row_count, duplicate_rows)

    # ------------------------------------------------------------------
    # Quality score (0–100) — computed after insights so critical-null
    # penalty can reference the insights list
    # ------------------------------------------------------------------
    quality_score = _compute_quality_score(
        row_count, column_count, null_cells,
        duplicate_rows, empty_columns, insights,
    )

    # ------------------------------------------------------------------
    # Dataset classification — keyword match on column names
    # ------------------------------------------------------------------
    dataset_classification = _classify_dataset(
        [col["column_name"] for col in columns_info]
    )

    # ------------------------------------------------------------------
    # summary_text — base stats, then one sentence per insight
    # ------------------------------------------------------------------
    parts = [
        f"Dataset com {row_count} linhas, {column_count} colunas, "
        f"{null_cells} células nulas e {len(numeric_cols)} colunas numéricas."
    ]
    for insight in insights:
        parts.append(insight["message"])

    summary_text = " ".join(parts)

    return {
        # scalar
        "row_count":       row_count,
        "column_count":    column_count,
        "null_cells":      null_cells,
        "numeric_columns": len(numeric_cols),
        "summary_text":    summary_text,
        # rich profiling
        "duplicate_rows":          duplicate_rows,
        "empty_columns":           empty_columns,
        "columns_info":            columns_info,
        "numeric_stats":           numeric_stats,
        "categorical_stats":       categorical_stats,
        "insights":                insights,
        "quality_score":           quality_score,
        "dataset_classification":  dataset_classification,
    }


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def main():
    # Force UTF-8 on stdout regardless of the OS locale or terminal encoding.
    # This is the only reliable way to guarantee accented characters (pt-BR)
    # are written correctly when stdout is piped (not a terminal).
    sys.stdout.reconfigure(encoding='utf-8')

    if len(sys.argv) < 2:
        print("Usage: python3 analyze_excel.py <file_path>", file=sys.stderr)
        sys.exit(1)

    file_path = sys.argv[1]

    try:
        result = analyze(file_path)
        print(json.dumps(result, ensure_ascii=False))
    except FileNotFoundError:
        print(f"File not found: {file_path}", file=sys.stderr)
        sys.exit(1)
    except Exception as exc:
        print(f"Error processing file: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
