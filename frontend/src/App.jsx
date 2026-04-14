import { useState, useEffect, useCallback } from "react";
import "./App.css";

const API_BASE = "http://localhost:3000/api";

// ---------------------------------------------------------------------------
// Status badge
// ---------------------------------------------------------------------------
const STATUS_STYLES = {
  done:       { background: "#dcfce7", color: "#15803d" },
  error:      { background: "#fee2e2", color: "#b91c1c" },
  processing: { background: "#fef9c3", color: "#854d0e" },
  pending:    { background: "#f1f5f9", color: "#475569" },
};

function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.pending;
  return (
    <span className="statusBadge" style={style}>
      {status}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Column type badge
// ---------------------------------------------------------------------------
const COL_TYPE_STYLES = {
  numeric:  { background: "#eff6ff", color: "#1d4ed8" },
  text:     { background: "#f0fdf4", color: "#15803d" },
  datetime: { background: "#fdf4ff", color: "#7e22ce" },
  boolean:  { background: "#fff7ed", color: "#c2410c" },
};

function ColTypeBadge({ type }) {
  const style = COL_TYPE_STYLES[type] || { background: "#f1f5f9", color: "#475569" };
  return (
    <span className="colTypeBadge" style={style}>
      {type}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatDate(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleString("pt-BR");
}

function formatNum(val) {
  if (val === null || val === undefined) return "—";
  const n = Number(val);
  if (Number.isNaN(n)) return "—";
  return n % 1 === 0
    ? n.toLocaleString("pt-BR")
    : n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
}

// ---------------------------------------------------------------------------
// Sub-components for the detail panel
// ---------------------------------------------------------------------------

function DetailMetrics({ analysis }) {
  const p = analysis.profile_json;
  return (
    <div className="detailGrid">
      <div className="detailMetric">
        <span>Linhas</span>
        <strong>{analysis.row_count.toLocaleString("pt-BR")}</strong>
      </div>
      <div className="detailMetric">
        <span>Colunas</span>
        <strong>{analysis.column_count}</strong>
      </div>
      <div className="detailMetric">
        <span>Nulos</span>
        <strong>{analysis.null_cells.toLocaleString("pt-BR")}</strong>
      </div>
      <div className="detailMetric">
        <span>Numéricas</span>
        <strong>{analysis.numeric_columns}</strong>
      </div>
      <div className="detailMetric">
        <span>Duplicadas</span>
        <strong>{p ? p.duplicate_rows.toLocaleString("pt-BR") : "—"}</strong>
      </div>
      <div className="detailMetric">
        <span>Cols. vazias</span>
        <strong>{p ? p.empty_columns : "—"}</strong>
      </div>
    </div>
  );
}

function ColumnsTable({ columns }) {
  if (!columns || columns.length === 0) return null;
  return (
    <div className="profileBlock">
      <h4 className="profileBlockTitle">Colunas ({columns.length})</h4>
      <div className="tableScroll">
        <table className="columnsTable">
          <thead>
            <tr>
              <th>Nome</th>
              <th>Tipo</th>
              <th>Nulos</th>
              <th>% Nulos</th>
              <th>Únicos</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((col) => (
              <tr key={col.column_name}>
                <td className="colName">{col.column_name}</td>
                <td><ColTypeBadge type={col.inferred_type} /></td>
                <td>{col.null_count}</td>
                <td>
                  <span
                    className={`nullPct${col.null_percentage > 50 ? " nullPctHigh" : col.null_percentage > 10 ? " nullPctMid" : ""}`}
                  >
                    {col.null_percentage}%
                  </span>
                </td>
                <td>{col.unique_values.toLocaleString("pt-BR")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function NumericStats({ stats }) {
  const entries = Object.entries(stats ?? {});
  if (entries.length === 0) return null;
  return (
    <div className="profileBlock">
      <h4 className="profileBlockTitle">Estatísticas numéricas</h4>
      <div className="statGroupList">
        {entries.map(([col, s]) => (
          <div className="statGroup" key={col}>
            <p className="statGroupName">{col}</p>
            <div className="numericStatRow">
              <div className="numericStatItem">
                <span>Mín</span>
                <strong>{formatNum(s.min)}</strong>
              </div>
              <div className="numericStatItem">
                <span>Máx</span>
                <strong>{formatNum(s.max)}</strong>
              </div>
              <div className="numericStatItem">
                <span>Média</span>
                <strong>{formatNum(s.mean)}</strong>
              </div>
              <div className="numericStatItem">
                <span>Mediana</span>
                <strong>{formatNum(s.median)}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Quality score — 0-100 visual block
// ---------------------------------------------------------------------------
const SCORE_TIERS = {
  high:   { color: "#15803d", background: "#dcfce7", border: "#86efac", label: "Boa" },
  medium: { color: "#b45309", background: "#fef3c7", border: "#fcd34d", label: "Regular" },
  low:    { color: "#b91c1c", background: "#fee2e2", border: "#fca5a5", label: "Crítica" },
};

function QualityScore({ score }) {
  if (score === null || score === undefined) return null;
  const tier = score >= 80 ? "high" : score >= 60 ? "medium" : "low";
  const cfg  = SCORE_TIERS[tier];
  return (
    <div
      className="qualityScoreCard"
      style={{ background: cfg.background, borderColor: cfg.border }}
    >
      <div className="qualityScoreNumber" style={{ color: cfg.color }}>
        {score}
        <span className="qualityScoreMax">/100</span>
      </div>
      <div className="qualityScoreInfo">
        <span className="qualityScoreTitle">Score de Qualidade</span>
        <span className="qualityScoreLabel" style={{ color: cfg.color }}>
          {cfg.label}
        </span>
        <div className="qualityScoreBar">
          <div
            className="qualityScoreBarFill"
            style={{ width: `${score}%`, background: cfg.color }}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dataset classification badge
// ---------------------------------------------------------------------------
const DATASET_META = {
  financial: { icon: "💰", label: "Financeiro" },
  sales:     { icon: "🛒", label: "Vendas" },
  customer:  { icon: "👥", label: "Clientes" },
  hr:        { icon: "🏢", label: "Recursos Humanos" },
  logistics: { icon: "🚚", label: "Logística" },
  generic:   { icon: "📋", label: "Genérico" },
};

function DatasetBadge({ classification }) {
  if (!classification) return null;
  const meta = DATASET_META[classification.label] ?? DATASET_META.generic;
  const confidenceLabel =
    classification.confidence === "high"   ? "alta"  :
    classification.confidence === "medium" ? "média" : null;

  return (
    <div className="datasetBadgeRow">
      <span className="datasetBadge">
        {meta.icon}&nbsp;{meta.label}
      </span>
      {confidenceLabel && (
        <span className="datasetConfidence">confiança {confidenceLabel}</span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Insight type → visual config
// ---------------------------------------------------------------------------
const INSIGHT_CONFIG = {
  small_dataset: {
    icon: "ℹ️",
    label: "Dataset pequeno",
    background: "#f8fafc",
    border: "#e2e8f0",
    color: "#64748b",
  },
  duplicate_rows: {
    icon: "♻️",
    label: "Linhas duplicadas",
    background: "#fff7ed",
    border: "#fed7aa",
    color: "#c2410c",
  },
  empty_column: {
    icon: "🕳️",
    label: "Coluna vazia",
    background: "#fafafa",
    border: "#d4d4d4",
    color: "#737373",
  },
  identifier: {
    icon: "🔑",
    label: "Identificador",
    background: "#eff6ff",
    border: "#bfdbfe",
    color: "#1e40af",
  },
  low_cardinality: {
    icon: "📊",
    label: "Baixa cardinalidade",
    background: "#f0fdf4",
    border: "#bbf7d0",
    color: "#15803d",
  },
  low_cardinality_caution: {
    icon: "📊",
    label: "Concentração (amostra pequena)",
    background: "#fafaf9",
    border: "#d6d3d1",
    color: "#78716c",
  },
  high_nulls_critical: {
    icon: "🔴",
    label: "Nulos críticos",
    background: "#fff1f2",
    border: "#fecdd3",
    color: "#be123c",
  },
  high_nulls_warning: {
    icon: "🟡",
    label: "Nulos elevados",
    background: "#fffbeb",
    border: "#fed7aa",
    color: "#b45309",
  },
};

function Insights({ insights }) {
  if (!insights || insights.length === 0) return null;

  return (
    <div className="insightsFocalBlock">
      <div className="insightsFocalHeader">
        <h4 className="insightsFocalTitle">Insights identificados automaticamente</h4>
        <span className="insightsFocalCount">
          {insights.length} insight{insights.length !== 1 ? "s" : ""}
        </span>
      </div>
      <div className="insightList">
        {insights.map((insight, i) => {
          const cfg = INSIGHT_CONFIG[insight.type] ?? {
            icon: "ℹ️",
            label: insight.type,
            background: "#f8fafc",
            border: "#e5e7eb",
            color: "#475569",
          };
          return (
            <div
              key={i}
              className="insightItem"
              style={{
                background: cfg.background,
                borderColor: cfg.border,
              }}
            >
              <span className="insightIcon">{cfg.icon}</span>
              <div className="insightBody">
                <span className="insightLabel" style={{ color: cfg.color }}>
                  {cfg.label}
                </span>
                <p className="insightMessage">{insight.message}</p>
                {insight.recommendations && insight.recommendations.length > 0 && (
                  <ul className="insightRecommendations">
                    {insight.recommendations.map((rec, j) => (
                      <li key={j}>{rec}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CategoricalStats({ stats }) {
  const entries = Object.entries(stats ?? {});
  if (entries.length === 0) return null;
  return (
    <div className="profileBlock">
      <h4 className="profileBlockTitle">Estatísticas categóricas</h4>
      <div className="statGroupList">
        {entries.map(([col, s]) => (
          <div className="statGroup" key={col}>
            <p className="statGroupName">
              {col}
              <span className="statGroupSub">{s.unique_values.toLocaleString("pt-BR")} valores únicos</span>
            </p>
            {s.top_values.length > 0 && (
              <div className="topValues">
                {s.top_values.map((tv) => (
                  <span className="topValueItem" key={tv.value}>
                    {tv.value}
                    <em>{tv.count}</em>
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// App
// ---------------------------------------------------------------------------
function App() {
  const [file, setFile]       = useState(null);
  const [result, setResult]   = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState("");
  const [success, setSuccess] = useState("");

  const [history, setHistory]               = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError]     = useState("");

  const [selectedId, setSelectedId]       = useState(null);
  const [detail, setDetail]               = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError]     = useState("");

  // -------------------------------------------------------------------------
  // Fetch upload history
  // -------------------------------------------------------------------------
  const fetchHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError("");

    try {
      const response = await fetch(`${API_BASE}/uploads`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao carregar histórico.");
      }

      setHistory(data.uploads);
    } catch (err) {
      setHistoryError(err.message || "Erro inesperado ao carregar histórico.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // -------------------------------------------------------------------------
  // Fetch detail for a single upload
  // -------------------------------------------------------------------------
  const fetchDetail = useCallback(async (uploadId) => {
    if (selectedId === uploadId) {
      setSelectedId(null);
      setDetail(null);
      return;
    }

    setSelectedId(uploadId);
    setDetail(null);
    setDetailError("");
    setDetailLoading(true);

    try {
      const response = await fetch(`${API_BASE}/analyses/${uploadId}`);
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao carregar detalhe.");
      }

      setDetail(data);
    } catch (err) {
      setDetailError(err.message || "Erro inesperado ao carregar detalhe.");
    } finally {
      setDetailLoading(false);
    }
  }, [selectedId]);

  // -------------------------------------------------------------------------
  // Upload handler
  // -------------------------------------------------------------------------
  const handleUpload = async () => {
    if (!file) {
      setError("Selecione um arquivo.");
      return;
    }

    setError("");
    setSuccess("");
    setResult(null);
    setLoading(true);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(`${API_BASE}/uploads`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Erro ao enviar arquivo.");
      }

      setResult(data);
      setSuccess("Arquivo processado com sucesso.");
      fetchHistory();
    } catch (err) {
      setError(err.message || "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------
  const analysis = result?.analysis;
  const upload   = result?.upload;

  return (
    <div className="page">

      {/* ------------------------------------------------------------------ */}
      {/* Upload card                                                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="card">
        <h1 className="title">Data Analytics Engine</h1>

        <p className="subtitle">
          Upload e análise automática de arquivos Excel
        </p>

        <div className="uploadBox">
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={(e) => setFile(e.target.files[0] || null)}
          />
          {file && (
            <p className="selectedFile">
              Arquivo selecionado: <strong>{file.name}</strong>
            </p>
          )}
        </div>

        <button
          className="uploadButton"
          onClick={handleUpload}
          disabled={loading}
        >
          {loading ? "Processando..." : "Enviar arquivo"}
        </button>

        {error   && <p className="errorMessage">{error}</p>}
        {success && <p className="successMessage">{success}</p>}

        {upload && (
          <div className="uploadInfo">
            <p><strong>Arquivo:</strong> {upload.original_name}</p>
            <p><strong>Status:</strong> {upload.status}</p>
            <p><strong>Processado em:</strong> {formatDate(upload.created_at)}</p>
          </div>
        )}

        {analysis && (
          <div className="resultBox">
            <h2 className="resultTitle">Resultado</h2>

            <p className="summaryText">{analysis.summary_text}</p>

            <div className="metricsGrid">
              <div className="metricCard">
                <span>Linhas</span>
                <strong>{analysis.row_count.toLocaleString("pt-BR")}</strong>
              </div>
              <div className="metricCard">
                <span>Colunas</span>
                <strong>{analysis.column_count}</strong>
              </div>
              <div className="metricCard">
                <span>Nulos</span>
                <strong>{analysis.null_cells.toLocaleString("pt-BR")}</strong>
              </div>
              <div className="metricCard">
                <span>Numéricas</span>
                <strong>{analysis.numeric_columns}</strong>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* History card                                                         */}
      {/* ------------------------------------------------------------------ */}
      <div className="card historyCard">
        <div className="historyHeader">
          <h2 className="historyTitle">Histórico de uploads</h2>

          <button
            className="refreshButton"
            onClick={fetchHistory}
            disabled={historyLoading}
            title="Atualizar histórico"
          >
            {historyLoading ? "Carregando..." : "↻ Atualizar"}
          </button>
        </div>

        {historyError && (
          <p className="errorMessage">{historyError}</p>
        )}

        {!historyLoading && !historyError && history.length === 0 && (
          <p className="historyEmpty">Nenhum upload ainda.</p>
        )}

        {history.length > 0 && (
          <div className="tableWrapper">
          <table className="historyTable">
            <thead>
              <tr>
                <th>#</th>
                <th>Arquivo</th>
                <th>Status</th>
                <th>Linhas</th>
                <th>Colunas</th>
                <th>Data</th>
              </tr>
            </thead>
            <tbody>
              {history.map((item) => (
                <tr
                  key={item.id}
                  className={`historyRow${item.id === selectedId ? " historyRowSelected" : ""}`}
                  onClick={() => fetchDetail(item.id)}
                >
                  <td className="historyId">{item.id}</td>
                  <td className="historyName">{item.original_name}</td>
                  <td><StatusBadge status={item.status} /></td>
                  <td>{item.row_count ?? "—"}</td>
                  <td>{item.column_count ?? "—"}</td>
                  <td className="historyDate">{formatDate(item.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}

        {/* ---------------------------------------------------------------- */}
        {/* Detail section                                                    */}
        {/* ---------------------------------------------------------------- */}
        <div className="detailSection">
          <h3 className="detailTitle">Detalhe do upload</h3>

          {!selectedId && !detailLoading && (
            <p className="detailEmpty">Selecione um upload para ver os detalhes.</p>
          )}

          {detailLoading && (
            <p className="detailEmpty">Carregando...</p>
          )}

          {detailError && !detailLoading && (
            <p className="errorMessage">{detailError}</p>
          )}

          {detail && !detailLoading && (
            <>
              {/* Upload meta */}
              <div className="detailMeta">
                <p>
                  <span className="detailLabel">Arquivo</span>
                  <span className="detailValue">{detail.upload.original_name}</span>
                </p>
                <p>
                  <span className="detailLabel">Status</span>
                  <StatusBadge status={detail.upload.status} />
                </p>
                <p>
                  <span className="detailLabel">Data</span>
                  <span className="detailValue">{formatDate(detail.upload.created_at)}</span>
                </p>
              </div>

              {detail.analysis ? (
                <>
                  {/* Contexto: tipo de dataset + score de qualidade */}
                  {detail.analysis.profile_json && (
                    <>
                      <DatasetBadge
                        classification={detail.analysis.profile_json.dataset_classification}
                      />
                      <QualityScore
                        score={detail.analysis.profile_json.quality_score}
                      />
                    </>
                  )}

                  {/* 1. Resumo da análise — diagnóstico principal */}
                  <div className="section">
                    <h4 className="sectionTitle">Resumo da análise</h4>
                    <p className="analysisHero">{detail.analysis.summary_text}</p>
                  </div>

                  {/* 2. Insights — foco principal do produto */}
                  {detail.analysis.profile_json && (
                    <Insights insights={detail.analysis.profile_json.insights} />
                  )}

                  {/* 3. Métricas */}
                  <div className="section">
                    <h4 className="sectionTitle">Métricas</h4>
                    <DetailMetrics analysis={detail.analysis} />
                  </div>

                  {/* 4. Detalhes técnicos */}
                  {detail.analysis.profile_json && (
                    <>
                      <ColumnsTable columns={detail.analysis.profile_json.columns_info} />
                      <NumericStats stats={detail.analysis.profile_json.numeric_stats} />
                      <CategoricalStats stats={detail.analysis.profile_json.categorical_stats} />
                    </>
                  )}
                </>
              ) : (
                <p className="detailFailNote">
                  Este upload não gerou análise porque o processamento falhou.
                </p>
              )}
            </>
          )}
        </div>
      </div>

    </div>
  );
}

export default App;
