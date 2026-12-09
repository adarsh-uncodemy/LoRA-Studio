import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { api } from "../api.js";
import { Status } from "./Jobs.jsx";

export default function JobDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [job, setJob] = useState(null);
  const [error, setError] = useState("");
  const statusRef = useRef("queued");

  const load = useCallback(
    () => api(`/jobs/${id}`).then((d) => { statusRef.current = d.job.status; setJob(d.job); }).catch((e) => setError(e.message)),
    [id]
  );

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (["queued", "running"].includes(statusRef.current)) load();
    }, 2500);
    return () => clearInterval(t);
  }, [load]);

  const cancel = async () => { try { await api(`/jobs/${id}/cancel`, { method: "POST" }); load(); } catch (e) { setError(e.message); } };
  const remove = async () => {
    if (!confirm("Delete this job and its adapter?")) return;
    try { await api(`/jobs/${id}`, { method: "DELETE" }); nav("/jobs"); } catch (e) { setError(e.message); }
  };
  const download = async () => {
    try {
      const res = await api(`/jobs/${id}/adapter`, { raw: true });
      const url = URL.createObjectURL(await res.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: `lora-adapter-${id}.zip` });
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e.message); }
  };

  if (!job) return <div className="muted">{error || "Loading…"}</div>;
  const active = ["queued", "running"].includes(job.status);
  const pct = job.maxSteps ? Math.round((job.step / job.maxSteps) * 100) : 0;
  const p = job.params || {};

  return (
    <>
      <div className="row between">
        <div>
          <Link to="/jobs" className="small">← All jobs</Link>
          <h2>{job.name} <Status s={job.status} /></h2>
          <div className="muted small">{job.baseModel} · dataset: {job.dataset?.name}</div>
        </div>
        <div className="row">
          {active && <button className="btn danger" onClick={cancel}>Cancel</button>}
          {job.status === "completed" && (
            <>
              <Link className="btn" to={`/playground?job=${job._id}`}>Try it</Link>
              <button className="btn ghost" onClick={download}>Download adapter</button>
            </>
          )}
          {!active && <button className="btn danger" onClick={remove}>Delete</button>}
        </div>
      </div>
      {error && <div className="error">{error}</div>}
      {job.error && <div className="error">{job.error}</div>}

      <div className="card">
        <div className="progress"><div style={{ width: `${pct}%` }} /></div>
        <div className="muted small">Step {job.step}/{job.maxSteps || "?"} · epoch {job.epoch} · {pct}%</div>
      </div>

      <div className="card">
        <h3>Training loss</h3>
        {job.metrics.length ? (
          <div style={{ height: 260 }}>
            <ResponsiveContainer>
              <LineChart data={job.metrics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#ececec" />
                <XAxis dataKey="step" stroke="#6b7280" />
                <YAxis stroke="#6b7280" domain={["auto", "auto"]} />
                <Tooltip contentStyle={{ background: "#fff", border: "1px solid #ececec" }} />
                <Line type="monotone" dataKey="loss" stroke="#ff5421" dot={false} strokeWidth={2} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : <div className="muted">Waiting for the first logged step…</div>}
      </div>

      <div className="grid">
        <div className="card">
          <h3>Hyperparameters</h3>
          <table><tbody>
            {Object.entries({ Epochs: p.epochs, "Learning rate": p.learningRate, "Batch size": p.batchSize,
              "LoRA r": p.loraR, "LoRA alpha": p.loraAlpha, "LoRA dropout": p.loraDropout, "Max length": p.maxLength })
              .map(([k, v]) => <tr key={k}><td className="muted">{k}</td><td>{v}</td></tr>)}
          </tbody></table>
        </div>
        <div className="card">
          <h3>Logs</h3>
          <pre className="logs">{job.logs.join("\n") || "No logs yet"}</pre>
        </div>
      </div>
    </>
  );
}
